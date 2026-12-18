import type { ClientRouter, ProfileRecord, ReactiveStore, TelemetryPipeline } from 'shared-browser-client-components';
import { selectCatalogState, selectProfilesState } from '../selectors/index.ts';
import type { ComposedBackendAdapter, ComposerState } from '../types.ts';

/** Dependencies required for profile management, maturity PIN verification, authentication, and privacy actions. */
export interface AccountAndPrivacyDeps {
  backend: ComposedBackendAdapter;
  store: ReactiveStore<ComposerState>;
  router: ClientRouter;
  telemetry?: TelemetryPipeline | null;
}

export function createAccountAndPrivacyActions({ backend, store, router, telemetry }: AccountAndPrivacyDeps) {
  const notify = (message: string): void => { store.dispatch('NOTIFICATION/PUSH', { message }); };
  const patch = (data: Record<string, unknown>): void => { store.dispatch('STATE/PATCH', data); };
  const track = (event: string, data: Record<string, unknown> = {}): void => { telemetry?.track(event, { ...data, backendId: backend.id }); };

  async function selectProfile(profileId: string): Promise<string> {
    await backend.profiles.select(profileId);
    store.dispatch('PROFILE/SELECT', profileId);
    patch({ maturityUnlocked: false });

    telemetry?.setContext?.({ activeProfileId: profileId });
    track('profile:select', { profileId });
    router.navigate('/');
    return profileId;
  }

  async function upsertProfile(profile: ProfileRecord): Promise<ProfileRecord> {
    const created = await backend.profiles.upsert(profile);
    patch({ profiles: { ...selectProfilesState(store.getState()), items: await backend.profiles.list() } });
    track('profile:upsert', { profileId: created.id, isKids: Boolean(created['isKids']) });
    notify(`Saved profile: ${created.name ?? ''}`);
    return created;
  }

  async function removeProfile(profileId: string): Promise<ProfileRecord[]> {
    await backend.profiles.remove(profileId);
    const items = await backend.profiles.list();
    patch({ profiles: { ...selectProfilesState(store.getState()), items } });
    track('profile:remove', { profileId });
    return items;
  }

  function verifyMaturityPin(pin: string): { verified: boolean } {
    const clean = String(pin || '').trim();
    const verified = /^\d{4}$/.test(clean) && clean !== '0000';
    patch({ maturityUnlocked: verified });
    track('profile:pin_verify', { verified });
    notify(verified ? 'Maturity PIN verified for this session.' : 'Invalid maturity PIN. Enter a 4-digit PIN (e.g. 1234).');
    return { verified };
  }

  async function submitAuth({ mode = 'email', email = '', password = '', code = '' }: { mode?: string; email?: string; password?: string; code?: string } = {}) {
    track('auth:login_attempt', { mode });
    try {
      const id = email || code || 'demo@example.com';
      const session = mode === 'quick-connect' && typeof backend.auth.initiateQuickConnect === 'function'
        ? (typeof backend.auth.pollQuickConnect === 'function'
          ? await backend.auth.pollQuickConnect((await backend.auth.initiateQuickConnect()).secret || code)
          : { authenticated: true, user: { name: 'QuickConnect User' }, accessToken: null })
        : await backend.auth.signInWithPassword({ username: id, email: id, password });

      store.dispatch('AUTH/SET_SESSION', { status: 'authenticated', user: session?.user || { name: email || 'Member' }, token: session?.accessToken || 'session-ok' });
      track('auth:login_success', { mode });
      notify('Signed in successfully.');
      router.navigate('/');
      return { ok: true, session };
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      track('auth:login_failure', { mode, reason: msg || 'auth-failed' });
      notify(`Authentication failed: ${msg || 'Try again.'}`);
      return { ok: false, error };
    }
  }

  return {
    selectProfile, upsertProfile, removeProfile, verifyMaturityPin, submitAuth,
    selectPlan(planId: string) { patch({ selectedPlanId: planId }); track('paywall:plan_select', { planId }); notify(`Selected plan: ${planId}`); return { planId }; },
    async clearWatchHistory() { const r = await backend.userData.clearWatchHistory(); store.dispatch('HISTORY/CLEAR'); track('privacy:clear_watch_history'); notify('Watch history cleared.'); return r; },
    clearSearchHistory() { patch({ catalog: { ...selectCatalogState(store.getState()), query: '', searchResults: [] } }); track('privacy:clear_search_history'); notify('Search history cleared.'); return { cleared: true }; },
    setDoNotSell(enabled = true) { const v = Boolean(enabled); patch({ privacy: { doNotSell: v } }); track('privacy:do_not_sell', { enabled: v }); notify(`Do Not Sell / Share preference ${v ? 'enabled' : 'disabled'}.`); return { doNotSell: v }; },
  };
}

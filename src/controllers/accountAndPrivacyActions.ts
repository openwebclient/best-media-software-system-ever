import type {
  ClientRouter,
  ProfileRecord,
  ReactiveStore,
  TelemetryPipeline,
} from 'shared-browser-client-components';
import { selectCatalogState, selectProfilesState } from '../selectors/index.ts';
import type { ComposedBackendAdapter, ComposerState } from '../types.ts';

/** Dependencies required for profile management, maturity PIN verification, authentication, and privacy actions. */
export interface AccountAndPrivacyDeps {
  backend: ComposedBackendAdapter;
  store: ReactiveStore<ComposerState>;
  router: ClientRouter;
  telemetry?: TelemetryPipeline | null;
}

export function createAccountAndPrivacyActions({
  backend,
  store,
  router,
  telemetry,
}: AccountAndPrivacyDeps) {
  const notify = (message: string): void => { store.dispatch('NOTIFICATION/PUSH', { message }); };
  const patch = (data: Record<string, unknown>): void => { store.dispatch('STATE/PATCH', data); };
  const track = (event: string, data: Record<string, unknown> = {}): void => {
    telemetry?.track(event, { ...data, backendId: backend.id });
  };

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
    const items = await backend.profiles.list();

    patch({ profiles: { ...selectProfilesState(store.getState()), items } });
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

  async function submitAuth({
    mode = 'email',
    email = '',
    password = '',
    code = '',
  }: { mode?: string; email?: string; password?: string; code?: string } = {}) {
    track('auth:login_attempt', { mode });
    try {
      const loginId = email || code || 'demo@example.com';
      let session: { authenticated: boolean; user?: unknown; accessToken?: string | null };

      if (mode === 'quick-connect' && typeof backend.auth.initiateQuickConnect === 'function') {
        const init = await backend.auth.initiateQuickConnect();
        session =
          typeof backend.auth.pollQuickConnect === 'function'
            ? await backend.auth.pollQuickConnect(init.secret || code)
            : { authenticated: true, user: { name: 'QuickConnect User' } };
      } else {
        session = await backend.auth.signInWithPassword({ username: loginId, email: loginId, password });
      }

      store.dispatch('AUTH/SET_SESSION', {
        status: 'authenticated',
        user: session?.user || { name: email || 'Member' },
        token: session?.accessToken || 'session-ok',
      });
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

  function selectPlan(planId: string) {
    patch({ selectedPlanId: planId });
    track('paywall:plan_select', { planId });
    notify(`Selected plan: ${planId}`);
    return { planId };
  }

  async function clearWatchHistory() {
    const res = await backend.userData.clearWatchHistory();
    store.dispatch('HISTORY/CLEAR');
    track('privacy:clear_watch_history');
    notify('Watch history cleared.');
    return res;
  }

  function clearSearchHistory() {
    patch({ catalog: { ...selectCatalogState(store.getState()), query: '', searchResults: [] } });
    track('privacy:clear_search_history');
    notify('Search history cleared.');
    return { cleared: true };
  }

  function setDoNotSell(enabled = true) {
    const value = Boolean(enabled);
    patch({ privacy: { doNotSell: value } });
    track('privacy:do_not_sell', { enabled: value });
    notify(`Do Not Sell / Share preference ${value ? 'enabled' : 'disabled'}.`);
    return { doNotSell: value };
  }

  return {
    selectProfile, upsertProfile, removeProfile, verifyMaturityPin,
    submitAuth, selectPlan, clearWatchHistory, clearSearchHistory, setDoNotSell,
  };
}

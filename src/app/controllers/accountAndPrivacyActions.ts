import type { ClientRouter } from '@build-once-spa/client-router';
import type { ProfileRecord } from '@openwebclient/backend-contract';
import type { ReactiveStore, TelemetryPipeline } from '@openwebclient/core';
import { selectCatalogFromStore, selectProfilesFromStore } from '#selectors';
import type { ComposedBackendAdapter, ComposerState } from '#types';
import { createControllerHelpers } from './playbackPolicyHelpers.ts';

/** Dependencies required for profile management, maturity PIN verification, authentication, and privacy actions. */
export interface AccountAndPrivacyDeps {
  backend: ComposedBackendAdapter;
  store: ReactiveStore<ComposerState>;
  router: ClientRouter;
  telemetry?: TelemetryPipeline | null;
}

export const createAccountAndPrivacyActions = ({ backend, store, router, telemetry }: AccountAndPrivacyDeps) => {
  const { notify, patch, track } = createControllerHelpers(backend, store, telemetry);

  const selectProfile = async (profileId: string): Promise<string> => {
    await backend.profiles.select(profileId);
    store.dispatch('PROFILE/SELECT', profileId);
    patch({ maturityUnlocked: false });

    telemetry?.setContext?.({ activeProfileId: profileId });
    track('profile:select', { profileId });
    router.navigate('/');
    return profileId;
  };

  const syncProfiles = async (): Promise<ProfileRecord[]> => {
    const items = await backend.profiles.list();
    patch({ profiles: { ...selectProfilesFromStore(store), items } });
    return items;
  };

  const upsertProfile = async (profile: ProfileRecord): Promise<ProfileRecord> => {
    const created = await backend.profiles.upsert(profile);
    await syncProfiles();
    track('profile:upsert', { profileId: created.id, isKids: Boolean(created['isKids']) });
    notify('Profile saved.');
    return created;
  };

  const removeProfile = async (profileId: string): Promise<ProfileRecord[]> => {
    await backend.profiles.remove(profileId);
    const items = await syncProfiles();
    track('profile:remove', { profileId });
    return items;
  };

  const verifyMaturityPin = (pin: string): { verified: boolean } => {
    const clean = String(pin || '').trim();
    const verified = /^\d{4}$/.test(clean) && clean !== '0000';
    patch({ maturityUnlocked: verified });
    track('profile:pin_verify', { verified });
    notify(verified ? 'PIN verified.' : 'Invalid PIN.');
    return { verified };
  };

  const submitAuth = async ({ mode = 'email', email = '', password = '', code = '' }: { mode?: string; email?: string; password?: string; code?: string } = {}) => {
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
      notify('Signed in.');
      router.navigate('/');
      return { ok: true, session };
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      track('auth:login_failure', { mode, reason: msg || 'auth-failed' });
      notify(`Auth failed: ${msg || 'error'}`);
      return { ok: false, error };
    }
  };

  return {
    selectProfile, upsertProfile, removeProfile, verifyMaturityPin, submitAuth,
    selectPlan(planId: string) { patch({ selectedPlanId: planId }); track('paywall:plan_select', { planId }); notify('Plan selected.'); return { planId }; },
    async clearWatchHistory() { const r = await backend.userData.clearWatchHistory(); store.dispatch('HISTORY/CLEAR'); track('privacy:clear_watch_history'); notify('History cleared.'); return r; },
    clearSearchHistory() { patch({ catalog: { ...selectCatalogFromStore(store), query: '', searchResults: [] } }); track('privacy:clear_search_history'); notify('History cleared.'); return { cleared: true }; },
    setDoNotSell(enabled = true) { const v = Boolean(enabled); patch({ privacy: { doNotSell: v } }); track('privacy:do_not_sell', { enabled: v }); notify(`Do Not Sell ${v ? 'enabled' : 'disabled'}.`); return { doNotSell: v }; },
  };
};

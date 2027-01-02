import type { ClientRouter } from '@build-once-spa/client-router';
import type { ProfileRecord } from '@openwebclient/data-types';
import type { ReactiveStore, TelemetryPipeline } from '@openwebclient/core';
import { selectCatalogFromStore, selectProfilesFromStore } from '#selectors';
import { STORE_ACTIONS, TELEMETRY_EVENTS, type ComposedBackendAdapter, type ComposerState } from '#types';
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
    store.dispatch(STORE_ACTIONS.PROFILE_SELECT, profileId);
    patch({ maturityUnlocked: false });
    telemetry?.setContext?.({ activeProfileId: profileId });

    track(TELEMETRY_EVENTS.PROFILE_SELECT, { profileId });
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
    track(TELEMETRY_EVENTS.PROFILE_UPSERT, { profileId: created.id, isKids: Boolean(created['isKids']) });
    notify('Saved.');
    return created;
  };

  const removeProfile = async (profileId: string): Promise<ProfileRecord[]> => {
    await backend.profiles.remove(profileId);
    const items = await syncProfiles();
    track(TELEMETRY_EVENTS.PROFILE_REMOVE, { profileId });
    return items;
  };

  const verifyMaturityPin = (pin: string): { verified: boolean } => {
    const clean = String(pin || '').trim(), verified = /^\d{4}$/.test(clean) && clean !== '0000';
    patch({ maturityUnlocked: verified });
    track(TELEMETRY_EVENTS.PROFILE_PIN_VERIFY, { verified });
    notify(verified ? 'PIN ok' : 'Bad PIN');
    return { verified };
  };

  const submitAuth = async ({ mode = 'email', email = '', password = '', code = '' }: { mode?: string; email?: string; password?: string; code?: string } = {}) => {
    track(TELEMETRY_EVENTS.AUTH_LOGIN_ATTEMPT, { mode });
    try {
      const id = email || code || 'demo@example.com';
      const session = mode === 'quick-connect' && backend.auth.initiateQuickConnect
        ? (backend.auth.pollQuickConnect
          ? await backend.auth.pollQuickConnect((await backend.auth.initiateQuickConnect()).secret || code)
          : { authenticated: true, user: { name: 'QuickConnect User' }, accessToken: null })
        : await backend.auth.signInWithPassword({ username: id, email: id, password });

      store.dispatch(STORE_ACTIONS.AUTH_SET_SESSION, { status: 'authenticated', user: session?.user || { name: email || 'Member' }, token: session?.accessToken || 'session-ok' });
      track(TELEMETRY_EVENTS.AUTH_LOGIN_SUCCESS, { mode }); notify('Signed in'); router.navigate('/');
      return { ok: true, session };
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : String(error);
      track(TELEMETRY_EVENTS.AUTH_LOGIN_FAILURE, { mode, reason: reason || 'auth-failed' });
      notify(`Auth failed: ${reason || 'error'}`);
      return { ok: false, error };
    }
  };

  return {
    selectProfile, upsertProfile, removeProfile, verifyMaturityPin, submitAuth,
    selectPlan(planId: string) { patch({ selectedPlanId: planId }); track(TELEMETRY_EVENTS.PAYWALL_PLAN_SELECT, { planId }); notify('Selected.'); return { planId }; },
    async clearWatchHistory() { const r = await backend.userData.clearWatchHistory(); store.dispatch(STORE_ACTIONS.HISTORY_CLEAR); track(TELEMETRY_EVENTS.PRIVACY_CLEAR_WATCH_HISTORY); notify('Cleared.'); return r; },
    clearSearchHistory() { patch({ catalog: { ...selectCatalogFromStore(store), query: '', searchResults: [] } }); track(TELEMETRY_EVENTS.PRIVACY_CLEAR_SEARCH_HISTORY); notify('Cleared.'); return { cleared: true }; },
    setDoNotSell(enabled = true) { const v = Boolean(enabled); patch({ privacy: { doNotSell: v } }); track(TELEMETRY_EVENTS.PRIVACY_DO_NOT_SELL, { enabled: v }); notify(`Do Not Sell ${v ? 'enabled' : 'disabled'}.`); return { doNotSell: v }; },
  };
};

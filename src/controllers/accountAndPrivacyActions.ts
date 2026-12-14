import type {
  ClientRouter,
  ProfileRecord,
  ReactiveStore,
  TelemetryPipeline,
} from 'shared-browser-client-components';
import {
  selectCatalogState,
  selectProfilesState,
} from '../selectors/index.ts';
import type { ComposedBackendAdapter, ComposerState } from '../types.ts';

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
  async function selectProfile(profileId: string): Promise<string> {
    await backend.profiles.select(profileId);
    store.dispatch('PROFILE/SELECT', profileId);
    store.dispatch('STATE/PATCH', { maturityUnlocked: false });
    telemetry?.setContext?.({ activeProfileId: profileId });
    telemetry?.track('profile:select', { profileId, backendId: backend.id });
    router.navigate('/');
    return profileId;
  }

  async function upsertProfile(profile: ProfileRecord): Promise<ProfileRecord> {
    const created = await backend.profiles.upsert(profile);
    const items = await backend.profiles.list();
    store.dispatch('STATE/PATCH', {
      profiles: { ...selectProfilesState(store.getState()), items },
    });
    telemetry?.track('profile:upsert', {
      profileId: created.id,
      isKids: Boolean(created['isKids']),
      backendId: backend.id,
    });
    store.dispatch('NOTIFICATION/PUSH', { message: `Saved profile: ${created.name ?? ''}` });
    return created;
  }

  async function removeProfile(profileId: string): Promise<ProfileRecord[]> {
    await backend.profiles.remove(profileId);
    const items = await backend.profiles.list();
    store.dispatch('STATE/PATCH', {
      profiles: { ...selectProfilesState(store.getState()), items },
    });
    telemetry?.track('profile:remove', { profileId, backendId: backend.id });
    return items;
  }

  function verifyMaturityPin(pin: string): { verified: boolean } {
    const clean = String(pin || '').trim();
    const verified = /^\d{4}$/.test(clean) && clean !== '0000';
    store.dispatch('STATE/PATCH', { maturityUnlocked: verified });
    telemetry?.track('profile:pin_verify', { verified, backendId: backend.id });
    store.dispatch('NOTIFICATION/PUSH', {
      message: verified
        ? 'Maturity PIN verified for this session.'
        : 'Invalid maturity PIN. Enter a 4-digit PIN (e.g. 1234).',
    });
    return { verified };
  }

  async function submitAuth({
    mode = 'email',
    email = '',
    password = '',
    code = '',
  }: { mode?: string; email?: string; password?: string; code?: string } = {}) {
    telemetry?.track('auth:login_attempt', { mode, backendId: backend.id });
    try {
      let session: { authenticated: boolean; user?: unknown; accessToken?: string | null };
      if (mode === 'quick-connect' && typeof backend.auth.initiateQuickConnect === 'function') {
        const init = await backend.auth.initiateQuickConnect();
        session =
          typeof backend.auth.pollQuickConnect === 'function'
            ? await backend.auth.pollQuickConnect(init.secret || code)
            : { authenticated: true, user: { name: 'QuickConnect User' } };
      } else {
        session = await backend.auth.signInWithPassword({
          username: email || code || 'demo@example.com',
          email: email || code || 'demo@example.com',
          password,
        });
      }
      store.dispatch('AUTH/SET_SESSION', {
        status: 'authenticated',
        user: session?.user || { name: email || 'Member' },
        token: session?.accessToken || 'session-ok',
      });
      telemetry?.track('auth:login_success', { mode, backendId: backend.id });
      store.dispatch('NOTIFICATION/PUSH', { message: 'Signed in successfully.' });
      router.navigate('/');
      return { ok: true, session };
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      telemetry?.track('auth:login_failure', { mode, reason: msg || 'auth-failed', backendId: backend.id });
      store.dispatch('NOTIFICATION/PUSH', { message: `Authentication failed: ${msg || 'Try again.'}` });
      return { ok: false, error };
    }
  }

  function selectPlan(planId: string) {
    store.dispatch('STATE/PATCH', { selectedPlanId: planId });
    telemetry?.track('paywall:plan_select', { planId, backendId: backend.id });
    store.dispatch('NOTIFICATION/PUSH', { message: `Selected plan: ${planId}` });
    return { planId };
  }

  async function clearWatchHistory() {
    const res = await backend.userData.clearWatchHistory();
    store.dispatch('HISTORY/CLEAR');
    telemetry?.track('privacy:clear_watch_history', { backendId: backend.id });
    store.dispatch('NOTIFICATION/PUSH', { message: 'Watch history cleared.' });
    return res;
  }

  function clearSearchHistory() {
    store.dispatch('STATE/PATCH', {
      catalog: { ...selectCatalogState(store.getState()), query: '', searchResults: [] },
    });
    telemetry?.track('privacy:clear_search_history', { backendId: backend.id });
    store.dispatch('NOTIFICATION/PUSH', { message: 'Search history cleared.' });
    return { cleared: true };
  }

  function setDoNotSell(enabled = true) {
    const value = Boolean(enabled);
    store.dispatch('STATE/PATCH', { privacy: { doNotSell: value } });
    telemetry?.track('privacy:do_not_sell', { enabled: value, backendId: backend.id });
    store.dispatch('NOTIFICATION/PUSH', {
      message: value ? 'Do Not Sell / Share preference enabled.' : 'Do Not Sell / Share preference disabled.',
    });
    return { doNotSell: value };
  }

  return { selectProfile, upsertProfile, removeProfile, verifyMaturityPin, submitAuth, selectPlan, clearWatchHistory, clearSearchHistory, setDoNotSell };
}

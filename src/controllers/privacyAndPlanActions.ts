import type {
  ReactiveStore,
  TelemetryPipeline,
} from 'shared-browser-client-components';
import { selectCatalogState } from '../selectors/index.ts';
import type { ComposedBackendAdapter, ComposerState } from '../types.ts';

/** Dependencies required to execute subscription plan selection and user privacy actions. */
export interface PrivacyAndPlanDeps {
  backend: ComposedBackendAdapter;
  store: ReactiveStore<ComposerState>;
  telemetry?: TelemetryPipeline | null;
}

export function createPrivacyAndPlanActions({
  backend,
  store,
  telemetry,
}: PrivacyAndPlanDeps) {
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

  return { selectPlan, clearWatchHistory, clearSearchHistory, setDoNotSell };
}

import type { I18nInstance, ReactiveStore, TelemetryPipeline } from 'shared-browser-client-components';
import { selectIsItemInWatchlistFromStore, selectLiveTvFromStore } from '#selectors';
import type { ComposedBackendAdapter, ComposerState } from '#types';
import { createAccountAndPrivacyActions, type AccountAndPrivacyDeps } from './accountAndPrivacyActions.ts';
import { createPlaybackAndCatalogActions, type PlaybackAndCatalogDeps } from './playbackAndCatalogActions.ts';
import { createControllerHelpers } from './playbackPolicyHelpers.ts';

/** Dependencies required for watchlist, Live TV DVR scheduling, server admin, and locale actions. */
export interface UserAndAdminDeps {
  backend: ComposedBackendAdapter; store: ReactiveStore<ComposerState>;
  i18n: I18nInstance; telemetry?: TelemetryPipeline | null;
}

/** Aggregated dependency contract for `createMediaActionsController`. */
export type MediaActionsControllerDeps = PlaybackAndCatalogDeps & UserAndAdminDeps & AccountAndPrivacyDeps;

export function createMediaActionsController(deps: MediaActionsControllerDeps) {
  if (!deps?.backend || !deps?.deviceContext || !deps?.store || !deps?.router) throw new TypeError('Missing media controller deps');

  const { backend, store, i18n, telemetry } = deps;
  const { notify, patch, track } = createControllerHelpers(backend, store, telemetry);
  const syncTimers = async (): Promise<void> => {
    patch({ liveTv: { ...selectLiveTvFromStore(store), timers: await backend.liveTv.listTimers() } });
  };

  return {
    ...createPlaybackAndCatalogActions(deps),
    ...createAccountAndPrivacyActions(deps),
    async toggleWatchlist(item: { id: string; title?: string }) {
      const saved = selectIsItemInWatchlistFromStore(store, item.id);
      await backend.userData.toggleWatchlist(item.id, !saved);
      const updated = await backend.userData.getWatchlist();

      store.dispatch('STATE/PATCH', { watchlist: updated });
      track(saved ? 'watchlist:remove' : 'watchlist:add', { itemId: item.id });
      notify(`${saved ? 'Removed from' : 'Added to'} watchlist.`);
      return updated;
    },
    async scheduleRecording(input: { programId?: string; channelId?: string; name?: string }) {
      const timer = await backend.liveTv.scheduleTimer(input);
      await syncTimers();
      track('livetv:record_schedule', { programId: input.programId, channelId: input.channelId, timerId: timer?.id ?? null });
      notify('Timer scheduled.');
      return timer;
    },
    async cancelRecording(timerId: string) {
      const res = await backend.liveTv.cancelTimer?.(timerId);
      await syncTimers();
      track('livetv:record_cancel', { timerId });
      notify('Cancelled timer.');
      return res;
    },
    async triggerLibraryScan() {
      const res = await backend.admin.triggerLibraryRefresh();
      store.dispatch('STATE/PATCH', { adminInfo: await backend.admin.getServerInfo() });
      track('admin:library_scan');
      notify('Library scan started.');
      return res;
    },
    setLocale(nextLocale: string) {
      const r = i18n.setLocale(nextLocale);
      store.dispatch('SETTINGS/UPDATE', { appLanguage: r.locale, textDirection: r.dir });
      return r;
    },
  };
}

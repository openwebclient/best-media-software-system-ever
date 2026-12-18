import type { I18nInstance, ReactiveStore, TelemetryPipeline } from 'shared-browser-client-components';
import { selectIsItemInWatchlist, selectLiveTvState } from '../selectors/index.ts';
import type { ComposedBackendAdapter, ComposerState } from '../types.ts';
import { createAccountAndPrivacyActions, type AccountAndPrivacyDeps } from './accountAndPrivacyActions.ts';
import { createPlaybackAndCatalogActions, type PlaybackAndCatalogDeps } from './playbackAndCatalogActions.ts';

/** Dependencies required for watchlist, Live TV DVR scheduling, server admin, and locale actions. */
export interface UserAndAdminDeps {
  backend: ComposedBackendAdapter; store: ReactiveStore<ComposerState>;
  i18n: I18nInstance; telemetry?: TelemetryPipeline | null;
}

/** Aggregated dependency contract for `createMediaActionsController`. */
export type MediaActionsControllerDeps = PlaybackAndCatalogDeps & UserAndAdminDeps & AccountAndPrivacyDeps;

export function createMediaActionsController(deps: MediaActionsControllerDeps) {
  if (!deps?.backend || !deps?.deviceContext || !deps?.store || !deps?.router) {
    throw new TypeError('createMediaActionsController: backend, deviceContext, store, and router are required');
  }

  const { backend, store, i18n, telemetry } = deps;
  const notify = (message: string): void => { store.dispatch('NOTIFICATION/PUSH', { message }); };
  const track = (event: string, data: Record<string, unknown> = {}): void => { telemetry?.track(event, { ...data, backendId: backend.id }); };
  const syncTimers = async (): Promise<void> => {
    store.dispatch('STATE/PATCH', { liveTv: { ...selectLiveTvState(store.getState()), timers: await backend.liveTv.listTimers() } });
  };

  return Object.freeze({
    ...createPlaybackAndCatalogActions(deps),
    ...createAccountAndPrivacyActions(deps),
    async toggleWatchlist(item: { id: string; title?: string }) {
      const saved = selectIsItemInWatchlist(store.getState(), item.id);
      await backend.userData.toggleWatchlist(item.id, !saved);
      const updated = await backend.userData.getWatchlist();

      store.dispatch('STATE/PATCH', { watchlist: updated });
      track(saved ? 'watchlist:remove' : 'watchlist:add', { itemId: item.id });
      notify(`${!saved ? 'Added to' : 'Removed from'} watchlist: ${item.title ?? ''}`);
      return updated;
    },
    async scheduleRecording(input: { programId?: string; channelId?: string; name?: string }) {
      const timer = await backend.liveTv.scheduleTimer(input);
      await syncTimers();
      track('livetv:record_schedule', { programId: input.programId, channelId: input.channelId, timerId: timer?.id ?? null });
      notify(`Scheduled DVR timer: ${input.name ?? ''}`);
      return timer;
    },
    async cancelRecording(timerId: string) {
      const res = await backend.liveTv.cancelTimer?.(timerId);
      await syncTimers();
      track('livetv:record_cancel', { timerId });
      notify('Cancelled DVR timer.');
      return res;
    },
    async triggerLibraryScan() {
      const res = await backend.admin.triggerLibraryRefresh();
      store.dispatch('STATE/PATCH', { adminInfo: await backend.admin.getServerInfo() });
      track('admin:library_scan');
      notify('Library scan started on server.');
      return res;
    },
    setLocale(nextLocale: string) {
      const r = i18n.setLocale(nextLocale);
      store.dispatch('SETTINGS/UPDATE', { appLanguage: r.locale, textDirection: r.dir });
      return r;
    },
  });
}

import type { ClientRouter } from '@build-once-spa/client-router';
import { APP_VIEW_ID } from '@openwebclient/app-kit/routing';
import type { AccessibilityAnnouncer, ReactiveStore, TelemetryPipeline } from '@openwebclient/core/types';
import type { MediaEpisode, MediaItem } from '@openwebclient/data-types';
import type { createAdBreakManager } from '@openwebclient/media-ads/adBreakManager';
import type { PlaybackEngine, createAudioQueue } from '@openwebclient/media-core';
import type { DeviceContext } from '@openwebclient/platform/types';
import {
  selectActiveProfile, selectCatalogFromStore, selectLibraries, selectPlaybackState, selectStoreState,
} from '#selectors';
import type { ComposedBackendAdapter, ComposerState, PlaybackInfoWithSubtitles } from '#types';
import { isRecord, toRecordArray } from '#utils';
import { loadViewRenderer } from '../composerRoutes.ts';
import { ensureComposerComponentsForView } from '../lazyComponentGroups.ts';
import { createControllerHelpers, createPlayNetworkUrlAction, isMatureRatingBlocked, normalizeSeasonList, playbackSessionTokens, resolveLibraryCollectionItems, startInitialAdPod } from './playbackPolicyHelpers.ts';
import { hydratePlayerRouteItem } from './playerRouteHydration.ts';

/** Dependencies required to execute catalog navigation, search, DRM/ad-aware playback, and stop actions. */
export interface PlaybackAndCatalogDeps {
  backend: ComposedBackendAdapter;
  deviceContext: DeviceContext;
  store: ReactiveStore<ComposerState>;
  router: ClientRouter;
  telemetry: TelemetryPipeline;
  announcer: AccessibilityAnnouncer;
  playback: PlaybackEngine;
  audioQueue: ReturnType<typeof createAudioQueue>;
  drm?: { probeSupportedKeySystem?: () => Promise<unknown> } | null | undefined;
  adBreakManager?: ReturnType<typeof createAdBreakManager> | null;
}

export const createPlaybackAndCatalogActions = (d: PlaybackAndCatalogDeps) => {
  const { backend, deviceContext, store, router, telemetry, announcer, playback, audioQueue, drm, adBreakManager } = d;
  const { notify, patch, track } = createControllerHelpers(backend, store, telemetry);
  let lastPlaybackInfo: PlaybackInfoWithSubtitles | null = null;
  let loadedDetailsItem: MediaItem | null = null;
  const patchCatalog = (p: Record<string, unknown>): void => patch({ catalog: { ...selectCatalogFromStore(store), ...p } });
  const recHistory = (item: { id: string; title: string }): void => { store.dispatch('HISTORY/RECORD', { id: item.id, title: item.title }); };

  const openItemDetails = async (itemId: string) => {
    const item = await backend.catalog.getItemDetails(itemId);
    if (!item) return null;
    loadedDetailsItem = item;

    const rec = isRecord(item) ? item : null;
    const seriesId = (rec && typeof rec['seriesId'] === 'string' && rec['seriesId']) || item.id;
    const itemSeasonId = rec && typeof rec['seasonId'] === 'string' && rec['seasonId'] ? rec['seasonId'] : null;
    let seasons = normalizeSeasonList(item.seasons), episodes = toRecordArray(item.episodes), activeSeasonId: string | null = itemSeasonId ?? seasons[0]?.id ?? null;

    try {
      const fetched = await backend.catalog.getSeasons?.(seriesId);
      if (Array.isArray(fetched) && fetched.length > 0) {
        seasons = normalizeSeasonList(fetched);
        activeSeasonId = (itemSeasonId && seasons.some((s) => s.id === itemSeasonId) ? itemSeasonId : seasons[0]?.id) ?? null;
        const eps = toRecordArray(await backend.catalog.getEpisodes?.(seriesId, activeSeasonId ?? undefined));
        if (eps.length > 0) episodes = eps;
      }
    } catch (err: unknown) { track('catalog:seasons_fallback', { itemId: item.id, reason: err instanceof Error ? err.message : String(err) }); }

    patchCatalog({ selectedItem: { ...item, seasons, activeSeasonId, episodes } });
    track('catalog:view_details', { itemId: item.id });
    const targetPath = `/details/${item.id}`;
    return router.getCurrent().path === targetPath ? router.getCurrent() : router.navigate(targetPath);
  };

  const openLibraryDetails = async (libraryId: string) => {
    const st = selectStoreState(store), lib = selectLibraries(st).find((l) => l.id === libraryId) ?? { id: libraryId, name: libraryId, kind: 'mixed' };
    const items = await resolveLibraryCollectionItems(backend, st, lib);
    patchCatalog({ selectedItem: { id: lib.id, title: lib.name, kind: lib.kind, contentKind: 'collection', collectionItems: items } });
    track('catalog:view_library', { libraryId: lib.id, count: items.length });
    return router.navigate(`/library/${encodeURIComponent(lib.id)}`);
  };

  const playItem = async (itemId: string, { upNextItem = null }: { upNextItem?: Record<string, unknown> | null } = {}) => {
    const cached = selectCatalogFromStore(store).selectedItem;
    const item = loadedDetailsItem?.id === itemId && isRecord(cached) && cached['id'] === itemId
      ? loadedDetailsItem
      : await backend.catalog.getItemDetails(itemId);
    if (!item) return null;

    const st = selectStoreState(store), prof = selectActiveProfile(st);
    if (isMatureRatingBlocked(prof?.isKids, item.rating, st.maturityUnlocked)) {
      track('playback:maturity_blocked', { itemId: item.id, rating: item.rating, profileId: prof?.id });
      notify(`PIN required for "${item.title}" (${item.rating}).`);
      return { blocked: true, reason: 'maturity-pin-required', item };
    }

    if (item.kind === 'AUDIO' && backend.capabilities.audioQueue) {
      const q = audioQueue.enqueue({ ...item }, { playNow: true });
      track('audio:play', { itemId: item.id });
      announcer.announce(`Audio: ${item.title}`);
      recHistory(item);
      notify(`Audio: ${item.title}`);
      return q;
    }

    void ensureComposerComponentsForView(APP_VIEW_ID.PLAYER).catch(() => []);
    void loadViewRenderer(APP_VIEW_ID.PLAYER).catch(() => null);
    const info = await backend.playback.resolvePlaybackInfo(item.id, { lowMemoryMode: deviceContext.playbackProfile.lowMemoryMode });
    if (!info || typeof info.streamUrl !== 'string' || !info.streamUrl.trim()) {
      lastPlaybackInfo = null; track('playback:unavailable', { itemId: item.id, reason: 'stream-unavailable' });
      return { blocked: true, reason: 'stream-unavailable', item };
    }

    lastPlaybackInfo = info;
    if (info.drm && drm?.probeSupportedKeySystem) await drm.probeSupportedKeySystem().catch(() => null);
    startInitialAdPod(info, adBreakManager);

    const state = playback.load(item, { playbackInfo: info, upNextItem });
    void Promise.resolve(backend.playback.reportProgress({ itemId: item.id, positionSec: state.positionSec, state: state.status, ...playbackSessionTokens(info) })).catch(() => undefined);
    recHistory(item);
    store.dispatch('ERROR/SET', null);

    track('playback:start', { itemId: item.id, playMethod: state.playMethod, maxBitrateKbps: state.hardwareConfig.maxBitrateKbps });
    announcer.announce(`Play: ${item.title}`);
    router.navigate(`/player/${item.id}`);
    return state;
  };

  return {
    getLastPlaybackInfo: () => lastPlaybackInfo,
    setLastPlaybackInfo: (info: PlaybackInfoWithSubtitles | null) => { lastPlaybackInfo = info; },
    openItemDetails,
    openLibraryDetails,
    playItem,
    hydratePlayerRoute: (itemId: string) => hydratePlayerRouteItem({ store, playback, telemetry, playItem }, itemId),
    playEpisode: async (item: { id?: string; episodes?: MediaEpisode[] } | null | undefined, ep: MediaEpisode | null | undefined) => {
      if (!ep?.id) return null;
      const eps = Array.isArray(item?.episodes) ? item.episodes : [], idx = eps.findIndex((x) => x.id === ep.id);
      track('catalog:select_episode', { seriesId: item?.id ?? null, episodeId: ep.id });
      return playItem(ep.id, { upNextItem: idx >= 0 && idx + 1 < eps.length ? (eps[idx + 1] ?? null) : null });
    },
    stopPlayback: async () => {
      const cur = selectPlaybackState(playback);
      if (!cur.item || cur.status === 'idle') return cur;
      const stopped = playback.stop();
      await backend.playback.stopPlayback?.({ itemId: cur.item.id, positionSec: cur.positionSec, ...playbackSessionTokens(lastPlaybackInfo) });
      track('playback:stop', { itemId: cur.item.id, positionSec: cur.positionSec });
      return stopped;
    },
    searchCatalog: async (query: string) => {
      const results = await backend.catalog.search(query);
      patchCatalog({ query: String(query || ''), searchResults: results });
      track('catalog:search', { query, count: results.length });
      return results;
    },
    playNetworkUrl: createPlayNetworkUrlAction({ store, router, telemetry, announcer, playback, onPlaybackInfo: (info) => { lastPlaybackInfo = info; } }),
  };
};

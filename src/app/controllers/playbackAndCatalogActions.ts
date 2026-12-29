import type { ClientRouter } from '@build-once-spa/client-router';
import type { MediaEpisode, PlaybackInfoResult } from '@openwebclient/backend-contract';
import type { AccessibilityAnnouncer, ReactiveStore, TelemetryPipeline } from '@openwebclient/core';
import type { PlaybackEngine, createAdBreakManager, createAudioQueue } from '@openwebclient/media-core';
import type { createDrmController } from '@openwebclient/media-shaka';
import type { DeviceContext } from '@openwebclient/platform';
import {
  selectActiveProfile, selectCatalogFromStore, selectLibraries, selectPlaybackState, selectStoreState,
} from '#selectors';
import type { ComposedBackendAdapter, ComposerState } from '#types';
import { toRecordArray } from '#utils';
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
  drm?: ReturnType<typeof createDrmController> | null;
  adBreakManager?: ReturnType<typeof createAdBreakManager> | null;
}

export const createPlaybackAndCatalogActions = (d: PlaybackAndCatalogDeps) => {
  const { backend, deviceContext, store, router, telemetry, announcer, playback, audioQueue, drm, adBreakManager } = d;
  const { notify, patch, track } = createControllerHelpers(backend, store, telemetry);
  let lastPlaybackInfo: PlaybackInfoResult | null = null;
  const patchCatalog = (p: Record<string, unknown>): void => patch({ catalog: { ...selectCatalogFromStore(store), ...p } });

  const openItemDetails = async (itemId: string) => {
    const item = await backend.catalog.getItemDetails(itemId);
    if (!item) return null;

    let seasons = normalizeSeasonList(item.seasons);
    let episodes = toRecordArray(item.episodes);
    let activeSeasonId: string | null = seasons[0]?.id ?? null;

    try {
      const fetched = await backend.catalog.getSeasons?.(item.id);
      if (Array.isArray(fetched) && fetched.length > 0) {
        seasons = normalizeSeasonList(fetched);
        activeSeasonId = seasons[0]?.id ?? null;
        const eps = await backend.catalog.getEpisodes?.(item.id, activeSeasonId ?? undefined);
        const normalizedEps = toRecordArray(eps);
        if (normalizedEps.length > 0) episodes = normalizedEps;
      }
    } catch (err: unknown) {
      track('catalog:seasons_fallback', { itemId: item.id, reason: err instanceof Error ? err.message : String(err) });
    }

    patchCatalog({ selectedItem: { ...item, seasons, activeSeasonId, episodes } });
    track('catalog:view_details', { itemId: item.id });
    return router.navigate(`/details/${item.id}`);
  };

  const openLibraryDetails = async (libraryId: string) => {
    const st = selectStoreState(store);
    const lib = selectLibraries(st).find((l) => l.id === libraryId) ?? { id: libraryId, name: libraryId, kind: 'mixed' };
    const items = await resolveLibraryCollectionItems(backend, st, lib);

    patchCatalog({ selectedItem: { id: lib.id, title: lib.name, kind: lib.kind, contentKind: 'collection', collectionItems: items } });
    track('catalog:view_library', { libraryId: lib.id, count: items.length });
    return router.navigate(`/library/${encodeURIComponent(lib.id)}`);
  };

  const playItem = async (itemId: string, { upNextItem = null }: { upNextItem?: Record<string, unknown> | null } = {}) => {
    const item = await backend.catalog.getItemDetails(itemId);
    if (!item) return null;

    const st = selectStoreState(store);
    const prof = selectActiveProfile(st);
    if (isMatureRatingBlocked(prof?.isKids, item.rating, st.maturityUnlocked)) {
      track('playback:maturity_blocked', { itemId: item.id, rating: item.rating, profileId: prof?.id });
      notify(`PIN required for "${item.title}" (${item.rating}).`);
      return { blocked: true, reason: 'maturity-pin-required', item };
    }

    if (item.kind === 'AUDIO' && backend.capabilities.audioQueue) {
      const q = audioQueue.enqueue({ ...item }, { playNow: true });
      track('audio:play', { itemId: item.id });
      announcer.announce(`Playing audio ${item.title}`);
      store.dispatch('HISTORY/RECORD', { id: item.id, title: item.title });
      notify(`Now playing audio: ${item.title}`);
      return q;
    }

    const playbackInfo = await backend.playback.resolvePlaybackInfo(item.id, { lowMemoryMode: deviceContext.playbackProfile.lowMemoryMode });
    if (!playbackInfo || typeof playbackInfo.streamUrl !== 'string' || playbackInfo.streamUrl.trim().length === 0) {
      lastPlaybackInfo = null;
      track('playback:unavailable', { itemId: item.id, reason: 'stream-unavailable' });
      return { blocked: true, reason: 'stream-unavailable', item };
    }
    lastPlaybackInfo = playbackInfo;
    if (playbackInfo.drm && drm?.probeSupportedKeySystem) await drm.probeSupportedKeySystem().catch(() => null);
    startInitialAdPod(playbackInfo, adBreakManager);

    const state = playback.load(item, { playbackInfo, upNextItem });
    await backend.playback.reportProgress({ itemId: item.id, positionSec: state.positionSec, state: state.status, ...playbackSessionTokens(playbackInfo) });

    store.dispatch('HISTORY/RECORD', { id: item.id, title: item.title });
    store.dispatch('ERROR/SET', null);
    track('playback:start', { itemId: item.id, playMethod: state.playMethod, maxBitrateKbps: state.hardwareConfig.maxBitrateKbps });
    announcer.announce(`Playing ${item.title}`);
    router.navigate(`/player/${item.id}`);
    return state;
  };

  const hydratePlayerRoute = async (itemId: string) => {
    return hydratePlayerRouteItem({ store, playback, telemetry, playItem }, itemId);
  };

  const playEpisode = async (item: { id?: string; episodes?: MediaEpisode[] } | null | undefined, ep: MediaEpisode | null | undefined) => {
    if (!ep?.id) return null;
    const eps = Array.isArray(item?.episodes) ? item.episodes : [];
    const idx = eps.findIndex((x) => x.id === ep.id);
    track('catalog:select_episode', { seriesId: item?.id ?? null, episodeId: ep.id });
    return playItem(ep.id, { upNextItem: idx >= 0 && idx + 1 < eps.length ? (eps[idx + 1] ?? null) : null });
  };

  const stopPlayback = async () => {
    const cur = selectPlaybackState(playback);
    if (!cur.item || cur.status === 'idle') return cur;

    const stopped = playback.stop();
    await backend.playback.stopPlayback?.({ itemId: cur.item.id, positionSec: cur.positionSec, ...playbackSessionTokens(lastPlaybackInfo) });
    track('playback:stop', { itemId: cur.item.id, positionSec: cur.positionSec });
    return stopped;
  };

  const searchCatalog = async (query: string) => {
    const results = await backend.catalog.search(query);
    patchCatalog({ query: String(query || ''), searchResults: results });
    track('catalog:search', { query, count: results.length });
    return results;
  };

  return {
    getLastPlaybackInfo: () => lastPlaybackInfo,
    openItemDetails, openLibraryDetails, playItem, playEpisode, hydratePlayerRoute, stopPlayback, searchCatalog,
    playNetworkUrl: createPlayNetworkUrlAction({ store, router, telemetry, announcer, playback, onPlaybackInfo: (info) => { lastPlaybackInfo = info; } }),
  };
};

import type {
  AccessibilityAnnouncer, ClientRouter, DeviceContext, MediaEpisode, PlaybackEngine, PlaybackInfoResult,
  ReactiveStore, TelemetryPipeline, createAdBreakManager, createAudioQueue, createDrmController,
} from 'shared-browser-client-components';
import { selectActiveProfile, selectCatalogState, selectLibraries } from '../selectors/index.ts';
import type { ComposedBackendAdapter, ComposerState } from '../types.ts';
import { createPlayNetworkUrlAction, isMatureRatingBlocked, resolveLibraryCollectionItems, startInitialAdPod } from './playbackPolicyHelpers.ts';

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

export function createPlaybackAndCatalogActions(d: PlaybackAndCatalogDeps) {
  const { backend, deviceContext, store, router, telemetry, announcer, playback, audioQueue, drm, adBreakManager } = d;
  let lastPlaybackInfo: PlaybackInfoResult | null = null;
  const patchCatalog = (patch: Record<string, unknown>): void => {
    store.dispatch('STATE/PATCH', { catalog: { ...selectCatalogState(store.getState()), ...patch } });
  };

  async function openItemDetails(itemId: string) {
    const item = await backend.catalog.getItemDetails(itemId);
    if (!item) return null;

    let seasons: Array<{ id: string; title: string }> = Array.isArray(item.seasons)
      ? (item.seasons as Array<{ id: string; title: string }>)
      : [];
    let episodes: Array<Record<string, unknown>> = Array.isArray(item.episodes)
      ? (item.episodes as Array<Record<string, unknown>>)
      : [];
    let activeSeasonId: string | null = seasons[0]?.id ?? null;

    try {
      const fetched = await backend.catalog.getSeasons?.(item.id);
      if (Array.isArray(fetched) && fetched.length > 0) {
        seasons = fetched
          .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === 'object')
          .map((s, i) => ({ id: String(s['id'] ?? `season-${i + 1}`), title: String(s['title'] ?? s['name'] ?? `Season ${i + 1}`) }));
        activeSeasonId = seasons[0]?.id ?? null;
        const eps = await backend.catalog.getEpisodes?.(item.id, activeSeasonId ?? undefined);
        if (Array.isArray(eps) && eps.length > 0) episodes = eps as Array<Record<string, unknown>>;
      }
    } catch { /* Adapters without season endpoints safely keep item.episodes */ }

    patchCatalog({ selectedItem: { ...item, seasons, activeSeasonId, episodes } });
    telemetry.track('catalog:view_details', { itemId: item.id, backendId: backend.id });
    return router.navigate(`/items/${item.id}`);
  }

  async function openLibraryDetails(libraryId: string) {
    const st = store.getState();
    const lib = selectLibraries(st).find((l) => l.id === libraryId) ?? { id: libraryId, name: libraryId, kind: 'mixed' };
    const items = await resolveLibraryCollectionItems(backend, st, lib);

    patchCatalog({ selectedItem: { id: lib.id, title: lib.name, kind: lib.kind, contentKind: 'collection', collectionItems: items } });
    telemetry.track('catalog:view_library', { libraryId: lib.id, count: items.length, backendId: backend.id });
    return router.navigate(`/libraries/${encodeURIComponent(lib.id)}`);
  }

  async function playItem(itemId: string, { upNextItem = null }: { upNextItem?: Record<string, unknown> | null } = {}) {
    const item = await backend.catalog.getItemDetails(itemId);
    if (!item) return null;

    const st = store.getState();
    const prof = selectActiveProfile(st);
    if (isMatureRatingBlocked(prof?.isKids, item.rating, st.maturityUnlocked)) {
      telemetry.track('playback:maturity_blocked', { itemId: item.id, rating: item.rating, profileId: prof?.id });
      store.dispatch('NOTIFICATION/PUSH', { message: `Maturity PIN required to play "${item.title}" (${item.rating}).` });
      return { blocked: true, reason: 'maturity-pin-required', item };
    }

    if (item.kind === 'AUDIO' && backend.capabilities.audioQueue) {
      const q = audioQueue.enqueue({ ...item }, { playNow: true });
      telemetry.track('audio:play', { itemId: item.id, backendId: backend.id });
      announcer.announce(`Playing audio ${item.title}`);
      return q;
    }

    const playbackInfo = await backend.playback.resolvePlaybackInfo(item.id, { lowMemoryMode: deviceContext.playbackProfile.lowMemoryMode });
    lastPlaybackInfo = playbackInfo;
    if (playbackInfo?.drm && drm?.probeSupportedKeySystem) await drm.probeSupportedKeySystem().catch(() => null);
    startInitialAdPod(playbackInfo, adBreakManager);

    const state = playback.load(item, { playbackInfo, upNextItem });
    await backend.playback.reportProgress({ itemId: item.id, positionSec: state.positionSec, state: state.status, sessionToken: playbackInfo.sessionToken, playSessionId: playbackInfo.playSessionId });

    store.dispatch('HISTORY/RECORD', { id: item.id, title: item.title });
    telemetry.track('playback:start', { itemId: item.id, backendId: backend.id, playMethod: state.playMethod, maxBitrateKbps: state.hardwareConfig.maxBitrateKbps });
    announcer.announce(`Playing ${item.title}`);
    router.navigate(`/watch/${item.id}`);
    return state;
  }

  async function playEpisode(item: { id?: string; episodes?: MediaEpisode[] } | null | undefined, ep: MediaEpisode | null | undefined) {
    if (!ep?.id) return null;
    const eps = Array.isArray(item?.episodes) ? item.episodes : [];
    const idx = eps.findIndex((x) => x.id === ep.id);
    telemetry.track('catalog:select_episode', { seriesId: item?.id ?? null, episodeId: ep.id, backendId: backend.id });
    return playItem(ep.id, { upNextItem: idx >= 0 && idx + 1 < eps.length ? (eps[idx + 1] ?? null) : null });
  }

  async function stopPlayback() {
    const cur = playback.getState();
    if (!cur.item || cur.status === 'idle') return cur;

    const stopped = playback.stop();
    await backend.playback.stopPlayback?.({ itemId: cur.item.id, positionSec: cur.positionSec, sessionToken: lastPlaybackInfo?.sessionToken, playSessionId: lastPlaybackInfo?.playSessionId });
    telemetry.track('playback:stop', { itemId: cur.item.id, positionSec: cur.positionSec, backendId: backend.id });
    return stopped;
  }

  async function searchCatalog(query: string) {
    const results = await backend.catalog.search(query);
    patchCatalog({ query: String(query || ''), searchResults: results });
    telemetry.track('catalog:search', { query, count: results.length, backendId: backend.id });
    return results;
  }

  return {
    getLastPlaybackInfo: () => lastPlaybackInfo,
    openItemDetails, openLibraryDetails, playItem, playEpisode, stopPlayback, searchCatalog,
    playNetworkUrl: createPlayNetworkUrlAction({ store, router, telemetry, announcer, playback, onPlaybackInfo: (info) => { lastPlaybackInfo = info; } }),
  };
}

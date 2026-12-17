import type {
  AccessibilityAnnouncer,
  ClientRouter,
  DeviceContext,
  MediaEpisode,
  PlaybackEngine,
  PlaybackInfoResult,
  ReactiveStore,
  TelemetryPipeline,
  createAdBreakManager,
  createAudioQueue,
  createDrmController,
} from 'shared-browser-client-components';
import { selectActiveProfile, selectCatalogState } from '../selectors/index.ts';
import type { ComposedBackendAdapter, ComposerState } from '../types.ts';
import { createPlayNetworkUrlAction } from './networkPlaybackAction.ts';
import { isMatureRatingBlocked, startInitialAdPod } from './playbackPolicyHelpers.ts';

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

export function createPlaybackAndCatalogActions({
  backend,
  deviceContext,
  store,
  router,
  telemetry,
  announcer,
  playback,
  audioQueue,
  drm,
  adBreakManager,
}: PlaybackAndCatalogDeps) {
  let lastPlaybackInfo: PlaybackInfoResult | null = null;

  async function openItemDetails(itemId: string) {
    const item = await backend.catalog.getItemDetails(itemId);
    if (!item) return null;

    let seasons: Array<{ id: string; title: string }> = [];
    let episodes: Array<Record<string, unknown>> = Array.isArray(item.episodes)
      ? (item.episodes as Array<Record<string, unknown>>)
      : [];
    let activeSeasonId: string | null = null;

    try {
      const fetchedSeasons = await backend.catalog.getSeasons?.(item.id);
      if (Array.isArray(fetchedSeasons) && fetchedSeasons.length > 0) {
        seasons = fetchedSeasons
          .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === 'object')
          .map((s, idx) => ({
            id: String(s['id'] ?? `season-${idx + 1}`),
            title: String(s['title'] ?? s['name'] ?? `Season ${idx + 1}`),
          }));
        activeSeasonId = seasons[0]?.id ?? null;
        const seasonEps = await backend.catalog.getEpisodes?.(item.id, activeSeasonId ?? undefined);
        if (Array.isArray(seasonEps) && seasonEps.length > 0) {
          episodes = seasonEps as Array<Record<string, unknown>>;
        }
      }
    } catch {
      // Single movies or adapters without season endpoints safely keep item.episodes
    }

    store.dispatch('STATE/PATCH', {
      catalog: {
        ...selectCatalogState(store.getState()),
        selectedItem: { ...item, seasons, activeSeasonId, episodes },
      },
    });
    telemetry.track('catalog:view_details', { itemId: item.id, backendId: backend.id });

    return router.navigate(`/items/${item.id}`);
  }

  async function playItem(
    itemId: string,
    { upNextItem = null }: { upNextItem?: Record<string, unknown> | null } = {},
  ) {
    const item = await backend.catalog.getItemDetails(itemId);
    if (!item) return null;

    const currentState = store.getState();
    const activeProfile = selectActiveProfile(currentState);
    if (isMatureRatingBlocked(activeProfile?.isKids, item.rating, currentState.maturityUnlocked)) {
      telemetry.track('playback:maturity_blocked', { itemId: item.id, rating: item.rating, profileId: activeProfile?.id });
      store.dispatch('NOTIFICATION/PUSH', { message: `Maturity PIN required to play "${item.title}" (${item.rating}).` });
      return { blocked: true, reason: 'maturity-pin-required', item };
    }

    if (item.kind === 'AUDIO' && backend.capabilities.audioQueue) {
      const queueState = audioQueue.enqueue({ ...item }, { playNow: true });
      telemetry.track('audio:play', { itemId: item.id, backendId: backend.id });
      announcer.announce(`Playing audio ${item.title}`);
      return queueState;
    }

    const playbackInfo = await backend.playback.resolvePlaybackInfo(item.id, {
      lowMemoryMode: deviceContext.playbackProfile.lowMemoryMode,
    });
    lastPlaybackInfo = playbackInfo;

    if (playbackInfo?.drm && drm?.probeSupportedKeySystem) {
      await drm.probeSupportedKeySystem().catch(() => null);
    }
    startInitialAdPod(playbackInfo, adBreakManager);

    const state = playback.load(item, { playbackInfo, upNextItem });
    await backend.playback.reportProgress({
      itemId: item.id, positionSec: state.positionSec, state: state.status,
      sessionToken: playbackInfo.sessionToken, playSessionId: playbackInfo.playSessionId,
    });

    store.dispatch('HISTORY/RECORD', { id: item.id, title: item.title });
    telemetry.track('playback:start', {
      itemId: item.id, backendId: backend.id,
      playMethod: state.playMethod, maxBitrateKbps: state.hardwareConfig.maxBitrateKbps,
    });
    announcer.announce(`Playing ${item.title}`);

    router.navigate(`/watch/${item.id}`);
    return state;
  }

  async function playEpisode(
    item: { id?: string; episodes?: MediaEpisode[] } | null | undefined,
    episode: MediaEpisode | null | undefined,
  ) {
    if (!episode?.id) return null;

    const episodes = Array.isArray(item?.episodes) ? item.episodes : [];
    const idx = episodes.findIndex((ep) => ep.id === episode.id);
    const upNextItem = idx >= 0 && idx + 1 < episodes.length ? (episodes[idx + 1] ?? null) : null;

    telemetry.track('catalog:select_episode', { seriesId: item?.id ?? null, episodeId: episode.id, backendId: backend.id });
    return playItem(episode.id, { upNextItem });
  }

  async function stopPlayback() {
    const cur = playback.getState();
    if (!cur.item || cur.status === 'idle') return cur;

    const stopped = playback.stop();
    if (typeof backend.playback.stopPlayback === 'function') {
      await backend.playback.stopPlayback({
        itemId: cur.item.id, positionSec: cur.positionSec,
        sessionToken: lastPlaybackInfo?.sessionToken, playSessionId: lastPlaybackInfo?.playSessionId,
      });
    }

    telemetry.track('playback:stop', { itemId: cur.item.id, positionSec: cur.positionSec, backendId: backend.id });
    return stopped;
  }

  async function searchCatalog(query: string) {
    const results = await backend.catalog.search(query);
    store.dispatch('STATE/PATCH', {
      catalog: { ...selectCatalogState(store.getState()), query: String(query || ''), searchResults: results },
    });
    telemetry.track('catalog:search', { query, count: results.length, backendId: backend.id });
    return results;
  }

  const playNetworkUrl = createPlayNetworkUrlAction({
    store,
    router,
    telemetry,
    announcer,
    playback,
    onPlaybackInfo: (info) => {
      lastPlaybackInfo = info;
    },
  });

  return {
    getLastPlaybackInfo: () => lastPlaybackInfo,
    openItemDetails,
    playItem,
    playEpisode,
    playNetworkUrl,
    stopPlayback,
    searchCatalog,
  };
}

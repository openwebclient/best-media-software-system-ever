import {
  selectActiveProfile,
  selectCatalogState,
} from '../selectors/index.js';

const MATURE_RATINGS = new Set(['TV-MA', 'R', 'NC-17', '18+']);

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
}) {
  let lastPlaybackInfo = null;

  async function openItemDetails(itemId) {
    const item = await backend.catalog.getItemDetails(itemId);
    store.dispatch('STATE/PATCH', {
      catalog: { ...selectCatalogState(store.getState()), selectedItem: item },
    });
    telemetry.track('catalog:view_details', {
      itemId: item.id,
      backendId: backend.id,
    });
    return router.navigate(`/items/${item.id}`);
  }

  async function playItem(itemId, { upNextItem = null } = {}) {
    const item = await backend.catalog.getItemDetails(itemId);
    const currentState = store.getState();
    const activeProfile = selectActiveProfile(currentState);
    if (
      activeProfile?.isKids &&
      MATURE_RATINGS.has(String(item.rating || '').toUpperCase()) &&
      !currentState.maturityUnlocked
    ) {
      telemetry.track('playback:maturity_blocked', {
        itemId: item.id, rating: item.rating, profileId: activeProfile.id,
      });
      store.dispatch('NOTIFICATION/PUSH', {
        message: `Maturity PIN required to play "${item.title}" (${item.rating}).`,
      });
      return { blocked: true, reason: 'maturity-pin-required', item };
    }

    if (item.kind === 'AUDIO' && backend.capabilities.audioQueue) {
      const queueState = audioQueue.enqueue(item, { playNow: true });
      telemetry.track('audio:play', { itemId: item.id, backendId: backend.id });
      announcer.announce(`Playing audio ${item.title}`);
      return queueState;
    }

    const playbackInfo = await backend.playback.resolvePlaybackInfo(item.id, {
      lowMemoryMode: deviceContext.playbackProfile.lowMemoryMode,
    });
    lastPlaybackInfo = playbackInfo;

    if (playbackInfo?.drm && drm?.probeSupportedKeySystem) {
      await drm.probeSupportedKeySystem(playbackInfo.drm).catch(() => null);
    }
    if (Array.isArray(playbackInfo?.adBreaks) && playbackInfo.adBreaks.length > 0 && adBreakManager?.startPod) {
      const firstPod = playbackInfo.adBreaks[0];
      adBreakManager.startPod(
        Array.isArray(firstPod?.ads) && firstPod.ads.length > 0
          ? firstPod
          : { id: firstPod?.id || 'pod-preroll', ads: [{ id: firstPod?.id || 'ad-1', durationSec: firstPod?.durationSec || 15 }] },
      );
    }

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

  async function playEpisode(item, episode) {
    if (!episode?.id) return null;
    const episodes = Array.isArray(item?.episodes) ? item.episodes : [];
    const idx = episodes.findIndex((ep) => ep.id === episode.id);
    const upNextItem = idx >= 0 && idx + 1 < episodes.length ? episodes[idx + 1] : null;
    telemetry.track('catalog:select_episode', {
      seriesId: item?.id ?? null,
      episodeId: episode.id,
      backendId: backend.id,
    });
    return playItem(episode.id, { upNextItem });
  }

  async function stopPlayback() {
    const cur = playback.getState();
    if (!cur.item || cur.status === 'idle') return cur;
    const stopped = playback.stop();
    if (typeof backend.playback.stopPlayback === 'function') {
      await backend.playback.stopPlayback({
        itemId: cur.item.id,
        positionSec: cur.positionSec,
        sessionToken: lastPlaybackInfo?.sessionToken,
        playSessionId: lastPlaybackInfo?.playSessionId,
      });
    }
    telemetry.track('playback:stop', {
      itemId: cur.item.id,
      positionSec: cur.positionSec,
      backendId: backend.id,
    });
    return stopped;
  }

  async function searchCatalog(query) {
    const results = await backend.catalog.search(query);
    store.dispatch('STATE/PATCH', {
      catalog: {
        ...selectCatalogState(store.getState()),
        query: String(query || ''),
        searchResults: results,
      },
    });
    telemetry.track('catalog:search', {
      query,
      count: results.length,
      backendId: backend.id,
    });
    return results;
  }

  return {
    getLastPlaybackInfo: () => lastPlaybackInfo,
    openItemDetails,
    playItem,
    playEpisode,
    stopPlayback,
    searchCatalog,
  };
}

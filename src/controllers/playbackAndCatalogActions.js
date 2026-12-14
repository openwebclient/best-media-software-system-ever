import { selectCatalogState } from '../selectors/index.js';

export function createPlaybackAndCatalogActions({
  backend,
  deviceContext,
  store,
  router,
  telemetry,
  announcer,
  playback,
  audioQueue,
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

  async function playItem(itemId) {
    const item = await backend.catalog.getItemDetails(itemId);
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
    const state = playback.load(item, { playbackInfo });

    await backend.playback.reportProgress({
      itemId: item.id,
      positionSec: state.positionSec,
      state: state.status,
      sessionToken: playbackInfo.sessionToken,
      playSessionId: playbackInfo.playSessionId,
    });
    store.dispatch('HISTORY/RECORD', { id: item.id, title: item.title });
    telemetry.track('playback:start', {
      itemId: item.id,
      backendId: backend.id,
      playMethod: state.playMethod,
      maxBitrateKbps: state.hardwareConfig.maxBitrateKbps,
    });
    announcer.announce(`Playing ${item.title}`);
    router.navigate(`/watch/${item.id}`);
    return state;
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
    searchCatalog,
  };
}

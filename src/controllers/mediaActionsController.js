import {
  selectCatalogState,
  selectIsItemInWatchlist,
  selectLiveTvState,
  selectProfilesState,
} from '../selectors/index.js';

/**
 * Domain action controller decoupling user commands from app bootstrap wiring
 * and consuming state strictly through atomic selectors (RFC-001 §7.3).
 */
export function createMediaActionsController({
  backend,
  deviceContext,
  store,
  router,
  i18n,
  telemetry,
  announcer,
  playback,
  audioQueue,
}) {
  if (!backend || !deviceContext || !store || !router) {
    throw new TypeError(
      'createMediaActionsController: backend, deviceContext, store, and router are required',
    );
  }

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

  async function toggleWatchlist(item) {
    const currentlySaved = selectIsItemInWatchlist(store.getState(), item.id);
    await backend.userData.toggleWatchlist(item.id, !currentlySaved);
    const updated = await backend.userData.getWatchlist();
    store.dispatch('STATE/PATCH', { watchlist: updated });
    store.dispatch('NOTIFICATION/PUSH', {
      message: `${!currentlySaved ? 'Added to' : 'Removed from'} watchlist: ${item.title}`,
    });
    return updated;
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

  async function scheduleRecording({ programId, channelId, name }) {
    const timer = await backend.liveTv.scheduleTimer({
      programId,
      channelId,
      name,
    });
    const timers = await backend.liveTv.listTimers();
    store.dispatch('STATE/PATCH', {
      liveTv: { ...selectLiveTvState(store.getState()), timers },
    });
    store.dispatch('NOTIFICATION/PUSH', {
      message: `Scheduled DVR timer: ${name}`,
    });
    return timer;
  }

  async function triggerLibraryScan() {
    const res = await backend.admin.triggerLibraryRefresh();
    const adminInfo = await backend.admin.getServerInfo();
    store.dispatch('STATE/PATCH', { adminInfo });
    store.dispatch('NOTIFICATION/PUSH', {
      message: 'Library scan started on server.',
    });
    return res;
  }

  async function upsertProfile(profile) {
    const created = await backend.profiles.upsert(profile);
    const items = await backend.profiles.list();
    store.dispatch('STATE/PATCH', {
      profiles: { ...selectProfilesState(store.getState()), items },
    });
    store.dispatch('NOTIFICATION/PUSH', {
      message: `Saved profile: ${created.name}`,
    });
    return created;
  }

  async function removeProfile(profileId) {
    await backend.profiles.remove(profileId);
    const items = await backend.profiles.list();
    store.dispatch('STATE/PATCH', {
      profiles: { ...selectProfilesState(store.getState()), items },
    });
    return items;
  }

  function setLocale(nextLocale) {
    const result = i18n.setLocale(nextLocale);
    store.dispatch('SETTINGS/UPDATE', {
      appLanguage: result.locale,
      textDirection: result.dir,
    });
    return result;
  }

  async function clearWatchHistory() {
    const res = await backend.userData.clearWatchHistory();
    store.dispatch('HISTORY/CLEAR');
    store.dispatch('NOTIFICATION/PUSH', {
      message: 'Watch history cleared.',
    });
    return res;
  }

  return Object.freeze({
    getLastPlaybackInfo: () => lastPlaybackInfo,
    openItemDetails,
    playItem,
    toggleWatchlist,
    searchCatalog,
    scheduleRecording,
    triggerLibraryScan,
    upsertProfile,
    removeProfile,
    setLocale,
    clearWatchHistory,
  });
}

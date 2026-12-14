import {
  selectIsItemInWatchlist,
  selectLiveTvState,
} from '../selectors/index.js';

export function createUserAndAdminActions({ backend, store, i18n, telemetry }) {
  async function toggleWatchlist(item) {
    const currentlySaved = selectIsItemInWatchlist(store.getState(), item.id);
    await backend.userData.toggleWatchlist(item.id, !currentlySaved);
    const updated = await backend.userData.getWatchlist();
    store.dispatch('STATE/PATCH', { watchlist: updated });
    telemetry?.track(currentlySaved ? 'watchlist:remove' : 'watchlist:add', {
      itemId: item.id,
      backendId: backend.id,
    });
    store.dispatch('NOTIFICATION/PUSH', {
      message: `${!currentlySaved ? 'Added to' : 'Removed from'} watchlist: ${item.title}`,
    });
    return updated;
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
    telemetry?.track('livetv:record_schedule', {
      programId,
      channelId,
      timerId: timer?.id ?? null,
      backendId: backend.id,
    });
    store.dispatch('NOTIFICATION/PUSH', {
      message: `Scheduled DVR timer: ${name}`,
    });
    return timer;
  }

  async function cancelRecording(timerId) {
    const res = await backend.liveTv.cancelTimer(timerId);
    const timers = await backend.liveTv.listTimers();
    store.dispatch('STATE/PATCH', {
      liveTv: { ...selectLiveTvState(store.getState()), timers },
    });
    telemetry?.track('livetv:record_cancel', {
      timerId,
      backendId: backend.id,
    });
    store.dispatch('NOTIFICATION/PUSH', {
      message: 'Cancelled DVR timer.',
    });
    return res;
  }

  async function triggerLibraryScan() {
    const res = await backend.admin.triggerLibraryRefresh();
    const adminInfo = await backend.admin.getServerInfo();
    store.dispatch('STATE/PATCH', { adminInfo });
    telemetry?.track('admin:library_scan', { backendId: backend.id });
    store.dispatch('NOTIFICATION/PUSH', {
      message: 'Library scan started on server.',
    });
    return res;
  }

  function setLocale(nextLocale) {
    const result = i18n.setLocale(nextLocale);
    store.dispatch('SETTINGS/UPDATE', {
      appLanguage: result.locale,
      textDirection: result.dir,
    });
    return result;
  }

  return {
    toggleWatchlist,
    scheduleRecording,
    cancelRecording,
    triggerLibraryScan,
    setLocale,
  };
}

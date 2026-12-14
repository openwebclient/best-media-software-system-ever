import {
  selectIsItemInWatchlist,
  selectLiveTvState,
  selectProfilesState,
} from '../selectors/index.js';

export function createUserAndAdminActions({ backend, store, i18n }) {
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

  return {
    toggleWatchlist,
    scheduleRecording,
    triggerLibraryScan,
    upsertProfile,
    removeProfile,
    setLocale,
    clearWatchHistory,
  };
}

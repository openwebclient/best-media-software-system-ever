import { selectDeviceContext as selectBaseDeviceContext } from 'shared-browser-client-components';

export const selectDeviceContext = (state) => selectBaseDeviceContext(state);

export const selectCatalogState = (state) =>
  state?.catalog ?? {
    hero: null,
    continueWatching: [],
    nextUp: [],
    rails: [],
    selectedItem: null,
    searchResults: [],
    query: '',
  };

export const selectSelectedItem = (state) =>
  selectCatalogState(state).selectedItem ?? null;

export const selectWatchlist = (state) =>
  Array.isArray(state?.watchlist) ? state.watchlist : [];

export const selectIsItemInWatchlist = (state, itemId) =>
  selectWatchlist(state).some((entry) => entry?.id === itemId);

export const selectWatchHistory = (state) =>
  Array.isArray(state?.watchHistory) ? state.watchHistory : [];

export const selectProfilesState = (state) =>
  state?.profiles ?? { items: [], activeProfileId: null };

export const selectActiveProfile = (state) => {
  const profiles = selectProfilesState(state);
  return profiles.items.find((p) => p.id === profiles.activeProfileId) || null;
};

export const selectLiveTvState = (state) =>
  state?.liveTv ?? { channels: [], programs: [], timers: [] };

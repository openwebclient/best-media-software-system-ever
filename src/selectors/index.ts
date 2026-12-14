import {
  selectDeviceContext as selectBaseDeviceContext,
  type DeviceStateLike,
  type ProfileRecord,
} from 'shared-browser-client-components';
import type { ComposerState, LiveTvSlice } from '../types.ts';

export const selectDeviceContext = (state?: DeviceStateLike | null) =>
  selectBaseDeviceContext(state);

export const selectCatalogState = (state?: Partial<ComposerState> | null) =>
  state?.catalog ?? {
    hero: null,
    continueWatching: [],
    nextUp: [],
    rails: [],
    selectedItem: null,
    searchResults: [],
    query: '',
  };

export const selectSelectedItem = (state?: Partial<ComposerState> | null) =>
  selectCatalogState(state).selectedItem ?? null;

export const selectWatchlist = (state?: Partial<ComposerState> | null) =>
  Array.isArray(state?.watchlist) ? state.watchlist : [];

export const selectIsItemInWatchlist = (
  state: Partial<ComposerState> | null | undefined,
  itemId: string,
): boolean => selectWatchlist(state).some((entry) => entry?.id === itemId);

export const selectWatchHistory = (state?: Partial<ComposerState> | null) =>
  Array.isArray(state?.watchHistory) ? state.watchHistory : [];

export const selectProfilesState = (state?: Partial<ComposerState> | null) =>
  state?.profiles ?? { items: [], activeProfileId: null };

export const selectActiveProfile = (
  state?: Partial<ComposerState> | null,
): (ProfileRecord & { isKids?: boolean }) | null => {
  const profiles = selectProfilesState(state);
  const found = profiles.items.find((p) => p['id'] === profiles.activeProfileId);
  return (found as (ProfileRecord & { isKids?: boolean }) | undefined) ?? null;
};

export const selectLiveTvState = (state?: Partial<ComposerState> | null): LiveTvSlice =>
  state?.liveTv ?? { channels: [], programs: [], timers: [] };

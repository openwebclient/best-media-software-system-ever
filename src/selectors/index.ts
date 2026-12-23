import { selectDeviceContext as selectBaseDeviceContext, type DeviceStateLike, type ProfileRecord } from 'shared-browser-client-components';
import type { ComposerState, LiveTvSlice } from '../types.ts';

export const selectDeviceContext = (s?: DeviceStateLike | null) => selectBaseDeviceContext(s);
export const selectCatalogState = (s?: Partial<ComposerState> | null) =>
  s?.catalog ?? { hero: null, continueWatching: [], nextUp: [], rails: [], selectedItem: null, searchResults: [], query: '' };
export const selectSelectedItem = (s?: Partial<ComposerState> | null) => selectCatalogState(s).selectedItem ?? null;
export const selectWatchlist = (s?: Partial<ComposerState> | null) => (Array.isArray(s?.watchlist) ? s.watchlist : []);
export const selectIsItemInWatchlist = (s: Partial<ComposerState> | null | undefined, id: string): boolean => selectWatchlist(s).some((e) => e?.id === id);
export const selectWatchHistory = (s?: Partial<ComposerState> | null) => (Array.isArray(s?.watchHistory) ? s.watchHistory : []);
export const selectProfilesState = (s?: Partial<ComposerState> | null) => s?.profiles ?? { items: [], activeProfileId: null };
export const selectActiveProfile = (s?: Partial<ComposerState> | null): (ProfileRecord & { isKids?: boolean }) | null => {
  const p = selectProfilesState(s);
  return ((p.items.find((x) => x['id'] === p.activeProfileId) as (ProfileRecord & { isKids?: boolean }) | undefined) ?? null);
};
export const selectLiveTvState = (s?: Partial<ComposerState> | null): LiveTvSlice => s?.liveTv ?? { channels: [], programs: [], timers: [] };
export const selectLibraries = (s?: Partial<ComposerState> | null) => (Array.isArray(s?.libraries) ? s.libraries : []);

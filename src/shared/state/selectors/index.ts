import type { ProfileRecord } from '@openwebclient/backend-contract';
import type { ReactiveStore } from '@openwebclient/core';
import type { PlaybackEngine } from '@openwebclient/media-core';
import { selectDeviceContext as selectBaseDeviceContext, type DeviceStateLike } from '@openwebclient/platform';
import type { ComposerApp, ComposerState, LiveTvSlice } from '#types';

type StoreReader = Pick<ReactiveStore<ComposerState>, 'getState'>;

export const selectDeviceContext = (s?: DeviceStateLike | null) => selectBaseDeviceContext(s);
export const selectCatalogState = (s?: Partial<ComposerState> | null) =>
  s?.catalog ?? { hero: null, continueWatching: [], nextUp: [], rails: [], selectedItem: null, searchResults: [], query: '' };
export const selectSelectedItem = (s?: Partial<ComposerState> | null) => selectCatalogState(s).selectedItem ?? null;
export const selectWatchlist = (s?: Partial<ComposerState> | null) => (Array.isArray(s?.watchlist) ? s.watchlist : []);
export const selectIsItemInWatchlist = (s: Partial<ComposerState> | null | undefined, id: string): boolean =>
  selectWatchlist(s).some((e) => e?.id === id);
export const selectWatchHistory = (s?: Partial<ComposerState> | null) => (Array.isArray(s?.watchHistory) ? s.watchHistory : []);
export const selectProfilesState = (s?: Partial<ComposerState> | null) => s?.profiles ?? { items: [], activeProfileId: null };

export const selectActiveProfile = (s?: Partial<ComposerState> | null): (ProfileRecord & { isKids?: boolean }) | null => {
  const p = selectProfilesState(s), found = p.items.find((x) => x['id'] === p.activeProfileId);
  if (!found) return null;
  return typeof found['isKids'] === 'boolean' ? { ...found, isKids: found['isKids'] } : { ...found };
};

export const selectLiveTvState = (s?: Partial<ComposerState> | null): LiveTvSlice =>
  s?.liveTv ?? { channels: [], programs: [], timers: [] };
export const selectLibraries = (s?: Partial<ComposerState> | null) => (Array.isArray(s?.libraries) ? s.libraries : []);

const fromStore = <T>(fn: (s?: Partial<ComposerState> | null) => T) => (store: StoreReader): T => fn(store.getState());

/** Reads the current root `ComposerState` snapshot through the selectors boundary. */
export const selectStoreState = (store: StoreReader): ComposerState => store.getState();

/** Reads the catalog slice directly from a reactive store. */
export const selectCatalogFromStore = fromStore(selectCatalogState);

/** Reads the selected catalog item directly from a reactive store. */
export const selectSelectedItemFromStore = fromStore(selectSelectedItem);

/** Returns whether an item ID is in the watchlist of a reactive store. */
export const selectIsItemInWatchlistFromStore = (store: StoreReader, id: string): boolean =>
  selectIsItemInWatchlist(store.getState(), id);

/** Reads the household profiles slice directly from a reactive store. */
export const selectProfilesFromStore = fromStore(selectProfilesState);

/** Reads the active profile directly from a reactive store. */
export const selectActiveProfileFromStore = fromStore(selectActiveProfile);

/** Reads the Live TV slice directly from a reactive store. */
export const selectLiveTvFromStore = fromStore(selectLiveTvState);

/** Reads the libraries slice directly from a reactive store. */
export const selectLibrariesFromStore = fromStore(selectLibraries);

/** Reads the active playback engine state through the selectors boundary. */
export const selectPlaybackState = (playback: Pick<PlaybackEngine, 'getState'>) => playback.getState();

/** Reads the active audio queue state through the selectors boundary. */
export const selectAudioQueueState = (audioQueue: Pick<ComposerApp['audioQueue'], 'getState'>) => audioQueue.getState();

/** Reads the active SyncPlay controller state through the selectors boundary. */
export const selectSyncPlayState = (syncPlay: Pick<ComposerApp['syncPlay'], 'getState'>) => syncPlay.getState();

/** Reads the active Cast controller state through the selectors boundary. */
export const selectCastState = (cast: Pick<ComposerApp['cast'], 'getState'>) => cast.getState();

import type { ReactiveStore } from '@openwebclient/core/types';
import type { createCastController } from '@openwebclient/media-core';
import type { createSyncPlayController } from '@openwebclient/media-syncplay/syncPlayController';
import { STORE_ACTIONS, type ComposedBackendAdapter, type ComposerState } from '#types';

/** Dependencies required to hydrate initial catalog, Live TV, and session slices from a backend. */
export interface HydrateFromBackendOptions {
  backend: ComposedBackendAdapter;
  store: ReactiveStore<ComposerState>;
  syncPlay: ReturnType<typeof createSyncPlayController>;
  cast: ReturnType<typeof createCastController>;
}

export const hydrateFromBackend = async ({ backend, store, syncPlay, cast }: HydrateFromBackendOptions): Promise<void> => {
  const c = backend.capabilities;
  const [libraries, home, watchlist, profiles, channels, programs, timers] = await Promise.all([
    backend.catalog.getLibraries(), backend.catalog.getHomeFeed(), backend.userData.getWatchlist(), backend.profiles.list(),
    c.liveTvEpg ? backend.liveTv.getChannels() : [], c.liveTvEpg ? backend.liveTv.getGuide() : [], c.dvrTimers ? backend.liveTv.listTimers() : [],
  ]);

  const adminInfo = c.serverAdmin ? await backend.admin.getServerInfo().catch(() => null) : null;
  if (c.syncPlay) await syncPlay.refreshGroups().catch(() => []);
  if (c.remoteCast) await cast.discoverSessions().catch(() => []);

  const sess = backend.auth.getSession();
  store.dispatch(STORE_ACTIONS.STATE_PATCH, {
    session: sess, libraries, watchlist, adminInfo, liveTv: { channels, programs, timers },
    catalog: {
      hero: home.hero, continueWatching: home.continueWatching || [], nextUp: home.nextUp || [],
      rails: home.rails || [], selectedItem: home.hero, searchResults: home.rails?.[0]?.items || [], query: '',
    },
    profiles: { items: profiles, activeProfileId: sess.activeProfileId || profiles[0]?.id || null },
  });
};

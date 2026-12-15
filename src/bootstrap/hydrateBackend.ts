import type {
  ReactiveStore,
  createCastController,
  createSyncPlayController,
} from 'shared-browser-client-components';
import type { ComposedBackendAdapter, ComposerState } from '../types.ts';

/** Dependencies required to hydrate initial catalog, Live TV, and session slices from a backend. */
export interface HydrateFromBackendOptions {
  backend: ComposedBackendAdapter;
  store: ReactiveStore<ComposerState>;
  syncPlay: ReturnType<typeof createSyncPlayController>;
  cast: ReturnType<typeof createCastController>;
}

export async function hydrateFromBackend({
  backend,
  store,
  syncPlay,
  cast,
}: HydrateFromBackendOptions): Promise<void> {
  const caps = backend.capabilities;

  const [libraries, homeFeed, watchlist, profiles, channels, programs, timers] =
    await Promise.all([
      backend.catalog.getLibraries(),
      backend.catalog.getHomeFeed(),
      backend.userData.getWatchlist(),
      backend.profiles.list(),
      caps.liveTvEpg ? backend.liveTv.getChannels() : Promise.resolve([]),
      caps.liveTvEpg ? backend.liveTv.getGuide() : Promise.resolve([]),
      caps.dvrTimers ? backend.liveTv.listTimers() : Promise.resolve([]),
    ]);

  const adminInfo = caps.serverAdmin
    ? await backend.admin.getServerInfo().catch(() => null)
    : null;

  if (caps.syncPlay) await syncPlay.refreshGroups().catch(() => []);
  if (caps.remoteCast) await cast.discoverSessions().catch(() => []);

  store.dispatch('STATE/PATCH', {
    session: backend.auth.getSession(),
    libraries,
    catalog: {
      hero: homeFeed.hero,
      continueWatching: homeFeed.continueWatching || [],
      nextUp: homeFeed.nextUp || [],
      rails: homeFeed.rails || [],
      selectedItem: homeFeed.hero,
      searchResults: homeFeed.rails?.[0]?.items || [],
      query: '',
    },
    watchlist,
    profiles: {
      items: profiles,
      activeProfileId:
        backend.auth.getSession().activeProfileId || profiles[0]?.id || null,
    },
    liveTv: { channels, programs, timers },
    adminInfo,
  });
}

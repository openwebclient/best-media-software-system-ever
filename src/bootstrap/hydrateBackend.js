/**
 * Hydrates initial application state from the injected `MediaBackendContract`,
 * respecting each backend's declared `capabilities` so unsupported endpoints are skipped.
 */
export async function hydrateFromBackend({ backend, store, syncPlay, cast }) {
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
      activeProfileId: backend.auth.getSession().activeProfileId || profiles[0]?.id || null,
    },
    liveTv: { channels, programs, timers },
    adminInfo,
  });
}

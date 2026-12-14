/**
 * Renders the active route view into `viewHost` using `sbc-*` Web Components,
 * preserving the persistent `<sbc-video-player>` instance across updates on `/watch/:id`.
 */
export function renderActiveView({ app, view, route, state, viewHost, playerContext }) {
  const caps = app.backend.capabilities;

  if (view === 'player') {
    if (!playerContext.el || !viewHost.contains(playerContext.el)) {
      viewHost.innerHTML = '';
      playerContext.el = document.createElement('sbc-video-player');
      playerContext.loadedStreamUrl = null;
      viewHost.appendChild(playerContext.el);
    }
    playerContext.el.playerState = app.playback.getState();
    const pbInfo = app.getLastPlaybackInfo?.();
    if (pbInfo?.streamUrl && playerContext.loadedStreamUrl !== pbInfo.streamUrl) {
      playerContext.loadedStreamUrl = pbInfo.streamUrl;
      playerContext.el.loadMedia({
        streamUrl: pbInfo.streamUrl,
        format: pbInfo.format || 'dash',
        drm: pbInfo.drm || null,
        deviceContext: app.deviceContext,
        eventBus: app.eventBus,
        subtitlesText: pbInfo.sampleSubtitlesVtt || null,
        autoplay: true,
      });
    }
    return;
  }

  playerContext.el = null;
  playerContext.loadedStreamUrl = null;
  viewHost.innerHTML = '';

  if (view === 'home' || view === 'browse') {
    if (view === 'home' && state.catalog.hero) {
      const hero = document.createElement('sbc-hero');
      hero.item = state.catalog.hero;
      viewHost.appendChild(hero);
    }
    for (const rail of state.catalog.rails || []) {
      const railEl = document.createElement(view === 'browse' ? 'sbc-recycler-rail' : 'sbc-carousel');
      railEl.titleText = rail.title;
      railEl.items = rail.items;
      viewHost.appendChild(railEl);
    }
    return;
  }

  if (view === 'libraries') {
    const libs = state.libraries || [];
    const carousel = document.createElement('sbc-carousel');
    carousel.titleText = `Media Libraries (${libs.length})`;
    carousel.items = libs.map((l) => ({ id: l.id, title: l.name, kind: l.kind, rating: 'LIB', durationLabel: '' }));
    viewHost.appendChild(carousel);
    return;
  }

  if (view === 'details') {
    const details = document.createElement('sbc-content-details');
    details.item = state.catalog.selectedItem || state.catalog.hero;
    viewHost.appendChild(details);
    return;
  }

  if (view === 'live-tv') {
    const guide = document.createElement('sbc-live-tv-guide');
    guide.channels = state.liveTv.channels;
    guide.programs = state.liveTv.programs;
    guide.timers = state.liveTv.timers;
    guide.supportsDvr = caps.dvrTimers;
    viewHost.appendChild(guide);
    return;
  }

  if (view === 'syncplay') {
    const sp = document.createElement('sbc-syncplay-panel');
    sp.syncState = app.syncPlay.getState();
    viewHost.appendChild(sp);
    return;
  }

  if (view === 'downloads') {
    const dl = document.createElement('sbc-downloads-panel');
    dl.downloads = app.downloads.list();
    viewHost.appendChild(dl);
    return;
  }

  if (view === 'cast') {
    const cp = document.createElement('sbc-cast-picker');
    cp.castState = app.cast.getState();
    viewHost.appendChild(cp);
    return;
  }

  if (view === 'search') {
    const search = document.createElement('sbc-search-view');
    search.query = state.catalog.query;
    search.results = state.catalog.searchResults;
    search.showVirtualKeyboard = Boolean(app.deviceContext.requiresVirtualKeyboard);
    viewHost.appendChild(search);
    return;
  }

  if (view === 'watchlist') {
    const carousel = document.createElement('sbc-carousel');
    carousel.titleText = `Watchlist (${state.watchlist.length})`;
    carousel.items = state.watchlist;
    viewHost.appendChild(carousel);
    return;
  }

  if (view === 'profiles') {
    const mgr = document.createElement('sbc-profile-manager');
    mgr.profiles = state.profiles.items;
    mgr.activeProfileId = state.profiles.activeProfileId;
    viewHost.appendChild(mgr);
    return;
  }

  if (view === 'plans') {
    viewHost.appendChild(document.createElement('sbc-paywall-plans'));
    return;
  }

  if (view === 'settings') {
    const settings = document.createElement('sbc-settings-router');
    settings.settings = state.settings;
    settings.deviceInfo = {
      targetId: app.deviceContext.targetId,
      clientClass: app.deviceContext.clientClass,
      backendId: app.backend.id,
      capabilities: app.backend.capabilities,
      basePath: app.router.basePath,
    };
    viewHost.appendChild(settings);

    const ccPrev = document.createElement('sbc-subtitle-previewer');
    ccPrev.subtitleStyle = app.playback.getState().subtitleStyle;
    viewHost.appendChild(ccPrev);
    return;
  }

  if (view === 'admin') {
    const dash = document.createElement('sbc-admin-dashboard');
    dash.serverInfo = state.adminInfo;
    viewHost.appendChild(dash);
    return;
  }

  if (view === 'auth') {
    const auth = document.createElement('sbc-auth-gate');
    auth.setAttribute('mode', caps.quickConnect ? 'quick-connect' : app.targetConfig.authMode || 'email');
    viewHost.appendChild(auth);
    return;
  }

  const errEl = document.createElement('sbc-error-screen');
  errEl.errorInfo = state.activeError || {
    code: 'ERR_NOT_FOUND',
    category: 'unknown',
    message: `Route not found: ${route.path}`,
    retryable: false,
  };
  viewHost.appendChild(errEl);
}

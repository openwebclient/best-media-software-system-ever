/**
 * Plain-JavaScript reactive view renderer stitching all 21 `sbc-*` Web Components
 * dynamically according to the active route, `DeviceContext`, and injected
 * `backend.capabilities` (Streaming OTT or Jellyfin Server).
 */
export function mountMediaViews(app, rootContainer, { onSwitchBackend = null } = {}) {
  if (!rootContainer) {
    throw new Error('mountMediaViews requires a root DOM container.');
  }

  const inset = app.deviceContext.safeAreaInsetPx || 0;
  const caps = app.backend.capabilities;

  rootContainer.innerHTML = `
    <div class="bmsse-shell" style="padding: ${inset}px;">
      <sbc-side-nav id="bmsse-nav"></sbc-side-nav>
      <main class="bmsse-main">
        <header class="bmsse-header">
          <div>
            <strong>${app.targetConfig.displayName}</strong>
            <div class="bmsse-sub">
              Target: <code>${app.deviceContext.targetId}</code> ·
              Backend DI: <code>${app.backend.id}</code> ·
              BasePath: <code>${app.router.basePath}</code>
            </div>
          </div>
          <div style="display:flex;gap:0.65rem;align-items:center;flex-wrap:wrap;">
            ${
              onSwitchBackend
                ? `<label style="font-size:0.82rem;color:#cbd5e1;">
                     Injected Backend:
                     <select id="bmsse-backend-select" style="background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:6px;padding:0.25rem 0.5rem;">
                       <option value="jellyfin" ${app.backend.flavor === 'jellyfin' ? 'selected' : ''}>Jellyfin Server (DI)</option>
                       <option value="ott" ${app.backend.flavor === 'ott' ? 'selected' : ''}>Streaming OTT / SVOD (DI)</option>
                     </select>
                   </label>`
                : ''
            }
            <sbc-app-version></sbc-app-version>
          </div>
        </header>
        <sbc-notification-center id="bmsse-notifs"></sbc-notification-center>
        <section id="bmsse-view"></section>
        <sbc-audio-mini-player id="bmsse-audio-bar"></sbc-audio-mini-player>
        <pre id="diagnostics"></pre>
      </main>
    </div>
  `;

  const navEl = rootContainer.querySelector('#bmsse-nav');
  const notifsEl = rootContainer.querySelector('#bmsse-notifs');
  const viewHost = rootContainer.querySelector('#bmsse-view');
  const audioBar = rootContainer.querySelector('#bmsse-audio-bar');
  const diagEl = rootContainer.querySelector('#diagnostics');
  const backendSel = rootContainer.querySelector('#bmsse-backend-select');

  if (backendSel && onSwitchBackend) {
    backendSel.addEventListener('change', () => onSwitchBackend(backendSel.value));
  }

  const navItems = [
    { path: '/', label: app.i18n.t('nav.home') },
    ...(caps.multiLibrary ? [{ path: '/libraries', label: app.i18n.t('nav.libraries') }] : []),
    { path: '/browse', label: app.i18n.t('nav.browse') },
    ...(caps.liveTvEpg ? [{ path: '/live-tv', label: app.i18n.t('nav.liveTv') }] : []),
    { path: '/search', label: app.i18n.t('nav.search') },
    { path: '/watchlist', label: app.i18n.t('nav.watchlist') },
    ...(caps.syncPlay ? [{ path: '/syncplay', label: app.i18n.t('nav.syncplay') }] : []),
    ...(caps.offlineDownloads ? [{ path: '/downloads', label: app.i18n.t('nav.downloads') }] : []),
    ...(caps.remoteCast ? [{ path: '/cast', label: app.i18n.t('nav.cast') }] : []),
    ...(caps.multiProfile ? [{ path: '/profiles', label: app.i18n.t('nav.profiles') }] : []),
    ...(!caps.serverAdmin ? [{ path: '/plans', label: app.i18n.t('nav.plans') }] : []),
    { path: '/settings', label: app.i18n.t('nav.settings') },
    ...(caps.serverAdmin ? [{ path: '/admin', label: app.i18n.t('nav.admin') }] : []),
  ];
  navEl.items = navItems;

  let mountedPlayerEl = null;
  let loadedPlayerStreamUrl = null;

  function renderView() {
    const route = app.router.getCurrent();
    const state = app.store.getState();
    const view = route.matched?.view || 'home';

    navEl.activePath = route.path;
    notifsEl.notifications = state.notifications;
    audioBar.queueState = app.audioQueue.getState();

    // Preserve persistent <sbc-video-player> instance while on the player view so <video> never resets!
    if (view === 'player' && mountedPlayerEl && viewHost.contains(mountedPlayerEl)) {
      mountedPlayerEl.playerState = app.playback.getState();
    } else {
      mountedPlayerEl = null;
      loadedPlayerStreamUrl = null;
      viewHost.innerHTML = '';
    }

    if (view === 'home' || view === 'browse') {
      if (view === 'home' && state.catalog.hero) {
        const hero = document.createElement('sbc-hero');
        hero.item = state.catalog.hero;
        viewHost.appendChild(hero);
      }
      for (const rail of state.catalog.rails || []) {
        const carousel = document.createElement(view === 'browse' ? 'sbc-recycler-rail' : 'sbc-carousel');
        carousel.titleText = rail.title;
        carousel.items = rail.items;
        viewHost.appendChild(carousel);
      }
    } else if (view === 'libraries') {
      const libs = state.libraries || [];
      const carousel = document.createElement('sbc-carousel');
      carousel.titleText = `Media Libraries (${libs.length})`;
      carousel.items = libs.map((l) => ({ id: l.id, title: l.name, kind: l.kind, rating: 'LIB', durationLabel: '' }));
      viewHost.appendChild(carousel);
    } else if (view === 'details') {
      const details = document.createElement('sbc-content-details');
      details.item = state.catalog.selectedItem || state.catalog.hero;
      viewHost.appendChild(details);
    } else if (view === 'player') {
      if (!mountedPlayerEl) {
        mountedPlayerEl = document.createElement('sbc-video-player');
        viewHost.appendChild(mountedPlayerEl);
      }
      const pState = app.playback.getState();
      mountedPlayerEl.playerState = pState;
      const pbInfo = app.getLastPlaybackInfo?.();
      if (pbInfo?.streamUrl && loadedPlayerStreamUrl !== pbInfo.streamUrl) {
        loadedPlayerStreamUrl = pbInfo.streamUrl;
        mountedPlayerEl.loadMedia({
          streamUrl: pbInfo.streamUrl,
          format: pbInfo.format || 'dash',
          drm: pbInfo.drm || null,
          deviceContext: app.deviceContext,
          eventBus: app.eventBus,
          subtitlesText: pbInfo.sampleSubtitlesVtt || null,
          autoplay: true,
        });
      }
    } else if (view === 'live-tv') {
      const guide = document.createElement('sbc-live-tv-guide');
      guide.channels = state.liveTv.channels;
      guide.programs = state.liveTv.programs;
      guide.timers = state.liveTv.timers;
      guide.supportsDvr = caps.dvrTimers;
      viewHost.appendChild(guide);
    } else if (view === 'syncplay') {
      const sp = document.createElement('sbc-syncplay-panel');
      sp.syncState = app.syncPlay.getState();
      viewHost.appendChild(sp);
    } else if (view === 'downloads') {
      const dl = document.createElement('sbc-downloads-panel');
      dl.downloads = app.downloads.list();
      viewHost.appendChild(dl);
    } else if (view === 'cast') {
      const cp = document.createElement('sbc-cast-picker');
      cp.castState = app.cast.getState();
      viewHost.appendChild(cp);
    } else if (view === 'search') {
      const search = document.createElement('sbc-search-view');
      search.query = state.catalog.query;
      search.results = state.catalog.searchResults;
      search.showVirtualKeyboard = Boolean(app.deviceContext.requiresVirtualKeyboard);
      viewHost.appendChild(search);
    } else if (view === 'watchlist') {
      const carousel = document.createElement('sbc-carousel');
      carousel.titleText = `Watchlist (${state.watchlist.length})`;
      carousel.items = state.watchlist;
      viewHost.appendChild(carousel);
    } else if (view === 'profiles') {
      const mgr = document.createElement('sbc-profile-manager');
      mgr.profiles = state.profiles.items;
      mgr.activeProfileId = state.profiles.activeProfileId;
      viewHost.appendChild(mgr);
    } else if (view === 'plans') {
      const plans = document.createElement('sbc-paywall-plans');
      viewHost.appendChild(plans);
    } else if (view === 'settings') {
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
    } else if (view === 'error') {
      const errEl = document.createElement('sbc-error-screen');
      errEl.errorInfo = state.activeError || {
        code: 'ERR_NOT_FOUND',
        category: 'unknown',
        message: `Route not found: ${route.path}`,
        retryable: false,
      };
      viewHost.appendChild(errEl);
    } else if (view === 'admin') {
      const dash = document.createElement('sbc-admin-dashboard');
      dash.serverInfo = state.adminInfo;
      viewHost.appendChild(dash);
    } else if (view === 'auth') {
      const auth = document.createElement('sbc-auth-gate');
      auth.setAttribute('mode', caps.quickConnect ? 'quick-connect' : app.targetConfig.authMode || 'email');
      viewHost.appendChild(auth);
    }

    diagEl.textContent = JSON.stringify(
      {
        app: 'best-media-software-system-ever',
        targetId: app.deviceContext.targetId,
        clientClass: app.deviceContext.clientClass,
        backendId: app.backend.id,
        route: route.path,
        view,
        basePath: app.router.basePath,
        publicPath: app.router.publicPath,
        packaged: app.router.packaged,
        inputMode: app.inputManager.getMode(),
      },
      null,
      2,
    );
  }

  rootContainer.addEventListener('sbc-navigate', (e) => app.router.navigate(e.detail.path));
  rootContainer.addEventListener('sbc-hero-action', (e) => {
    if (e.detail.action === 'play') app.playItem(e.detail.item.id);
    else if (e.detail.action === 'details') app.openItemDetails(e.detail.item.id);
    else if (e.detail.action === 'watchlist') app.toggleWatchlist(e.detail.item);
  });
  rootContainer.addEventListener('sbc-select-item', (e) => {
    if (e.detail.id) app.openItemDetails(e.detail.id);
  });
  rootContainer.addEventListener('sbc-details-action', (e) => {
    if (e.detail.action === 'play') app.playItem(e.detail.item.id);
    else if (e.detail.action === 'watchlist') app.toggleWatchlist(e.detail.item);
  });
  rootContainer.addEventListener('sbc-player-action', async (e) => {
    const cmd = e.detail.command;
    const cur = app.playback.getState();
    if (cmd === 'toggle-play') cur.status === 'playing' ? app.playback.pause() : app.playback.play();
    else if (cmd === 'seek-back') app.playback.seek(cur.positionSec - 10);
    else if (cmd === 'seek-forward') app.playback.seek(cur.positionSec + 10);
    else if (cmd === 'seek' && typeof e.detail.positionSec === 'number') app.playback.seek(e.detail.positionSec);
    else if (cmd === 'set-subtitle') app.playback.setSubtitleTrack(e.detail.subtitleTrack);
    else if (cmd === 'set-audio') app.playback.setAudioTrack(e.detail.audioTrack);
    else if (cmd === 'set-rate') app.playback.setPlaybackRate(e.detail.rate);
    else if (cmd === 'download' && cur.item) {
      await app.downloads.queueDownload(cur.item);
      app.store.dispatch('NOTIFICATION/PUSH', { message: `Saved offline: ${cur.item.title}` });
    } else if (cmd === 'skip') app.playback.skipActiveSegment();
    else if (cmd === 'play-next' && cur.upNextItem) await app.playItem(cur.upNextItem.id);
    renderView();
  });
  rootContainer.addEventListener('sbc-livetv-action', async (e) => {
    if (e.detail.action === 'tune') await app.playItem(e.detail.channelId);
    else if (e.detail.action === 'record') await app.scheduleRecording(e.detail);
    renderView();
  });
  rootContainer.addEventListener('sbc-syncplay-action', async (e) => {
    if (e.detail.action === 'create') await app.syncPlay.createGroup('New Watch Party');
    else if (e.detail.action === 'join') await app.syncPlay.joinGroup(e.detail.groupId);
    else if (e.detail.action === 'leave') await app.syncPlay.leaveGroup();
    else if (e.detail.action === 'play' || e.detail.action === 'pause') {
      await app.syncPlay.sendCommand(e.detail.action);
    }
    renderView();
  });
  rootContainer.addEventListener('sbc-audio-action', (e) => {
    const cmd = e.detail.command;
    if (cmd === 'toggle-play') app.audioQueue.togglePlay();
    else if (cmd === 'next') app.audioQueue.next();
    else if (cmd === 'prev') app.audioQueue.prev();
    else if (cmd === 'shuffle') app.audioQueue.toggleShuffle();
    else if (cmd === 'repeat') app.audioQueue.cycleRepeat();
    renderView();
  });
  rootContainer.addEventListener('sbc-download-action', (e) => {
    if (e.detail.action === 'remove') app.downloads.removeDownload(e.detail.itemId);
    renderView();
  });
  rootContainer.addEventListener('sbc-cast-action', (e) => {
    if (e.detail.action === 'select') app.cast.selectTarget(e.detail.sessionId);
    renderView();
  });
  rootContainer.addEventListener('sbc-subtitle-style-change', (e) => {
    app.playback.setSubtitleStyle(e.detail);
    renderView();
  });
  rootContainer.addEventListener('sbc-admin-action', async (e) => {
    if (e.detail.action === 'refresh-library') await app.triggerLibraryScan();
    renderView();
  });
  rootContainer.addEventListener('sbc-search', (e) => app.searchCatalog(e.detail.query));
  rootContainer.addEventListener('sbc-profile-select', async (e) => {
    await app.backend.profiles.select(e.detail.profileId);
    app.store.dispatch('PROFILE/SELECT', e.detail.profileId);
    app.router.navigate('/');
  });
  rootContainer.addEventListener('sbc-profile-manage', async (e) => {
    const { action, profileId, profile } = e.detail;
    if (action === 'select') {
      await app.backend.profiles.select(profileId);
      app.store.dispatch('PROFILE/SELECT', profileId);
      app.router.navigate('/');
    } else if (action === 'create' && profile?.name) {
      await app.upsertProfile(profile);
    } else if (action === 'remove' && profileId) {
      await app.removeProfile(profileId);
    }
    renderView();
  });
  rootContainer.addEventListener('sbc-setting-change', (e) => {
    if (e.detail.key === 'appLanguage') {
      app.setLocale(e.detail.value);
    } else {
      app.store.dispatch('SETTINGS/UPDATE', { [e.detail.key]: e.detail.value });
    }
  });
  rootContainer.addEventListener('sbc-privacy-action', async (e) => {
    if (e.detail.action === 'clear-watch-history') await app.clearWatchHistory();
    renderView();
  });
  rootContainer.addEventListener('sbc-error-recovery', (e) => {
    app.errorManager.clear();
    if (e.detail.action === 'reauth') app.router.navigate('/auth');
    else app.router.navigate('/');
  });
  rootContainer.addEventListener('sbc-dismiss-notification', (e) => {
    app.store.dispatch('NOTIFICATION/DISMISS', e.detail.id);
  });

  const unsubRouter = app.router.subscribe(renderView);
  const unsubStore = app.store.subscribe(renderView);
  renderView();

  return () => {
    unsubRouter();
    unsubStore();
  };
}

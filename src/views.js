/**
 * Plain-JavaScript reactive view renderer stitching `sbc-*` Web Components
 * into active screens based on router state and DeviceContext capabilities.
 */
export function mountMediaViews(app, rootContainer) {
  if (!rootContainer) {
    throw new Error('mountMediaViews requires a root DOM container.');
  }

  const inset = app.deviceContext.safeAreaInsetPx || 0;
  rootContainer.innerHTML = `
    <div class="bmsse-shell" style="padding: ${inset}px;">
      <sbc-side-nav id="bmsse-nav"></sbc-side-nav>
      <main class="bmsse-main">
        <header class="bmsse-header">
          <div>
            <strong>${app.targetConfig.displayName}</strong>
            <div class="bmsse-sub">
              Target: <code>${app.deviceContext.targetId}</code> ·
              Class: <code>${app.deviceContext.clientClass}</code> ·
              BasePath: <code>${app.router.basePath}</code>
            </div>
          </div>
          <sbc-app-version></sbc-app-version>
        </header>
        <sbc-notification-center id="bmsse-notifs"></sbc-notification-center>
        <section id="bmsse-view"></section>
        <pre id="diagnostics"></pre>
      </main>
    </div>
  `;

  const navEl = rootContainer.querySelector('#bmsse-nav');
  const notifsEl = rootContainer.querySelector('#bmsse-notifs');
  const viewHost = rootContainer.querySelector('#bmsse-view');
  const diagEl = rootContainer.querySelector('#diagnostics');

  navEl.items = [
    { path: '/', label: app.i18n.t('nav.home') },
    { path: '/browse', label: app.i18n.t('nav.browse') },
    { path: '/search', label: app.i18n.t('nav.search') },
    { path: '/watchlist', label: app.i18n.t('nav.watchlist') },
    { path: '/profiles', label: app.i18n.t('nav.profiles') },
    { path: '/settings', label: app.i18n.t('nav.settings') },
  ];

  function renderView() {
    const route = app.router.getCurrent();
    const state = app.store.getState();
    const view = route.matched?.view || 'home';

    navEl.activePath = route.path;
    notifsEl.notifications = state.notifications;
    viewHost.innerHTML = '';

    if (view === 'home' || view === 'browse') {
      if (view === 'home') {
        const hero = document.createElement('sbc-hero');
        hero.item = state.catalog.hero;
        viewHost.appendChild(hero);
      }
      for (const rail of state.catalog.rails) {
        const carousel = document.createElement('sbc-carousel');
        carousel.titleText = rail.title;
        carousel.items = rail.items;
        viewHost.appendChild(carousel);
      }
    } else if (view === 'details') {
      const details = document.createElement('sbc-content-details');
      details.item = state.catalog.selectedItem || state.catalog.hero;
      viewHost.appendChild(details);
    } else if (view === 'player') {
      const player = document.createElement('sbc-video-player');
      player.playerState = app.playback.getState();
      viewHost.appendChild(player);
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
      const switcher = document.createElement('sbc-profile-switcher');
      switcher.profiles = state.profiles.items;
      viewHost.appendChild(switcher);
    } else if (view === 'settings') {
      const settings = document.createElement('sbc-settings-panel');
      settings.settings = state.settings;
      settings.deviceInfo = {
        targetId: app.deviceContext.targetId,
        clientClass: app.deviceContext.clientClass,
        inputMode: app.inputManager.getMode(),
        basePath: app.router.basePath,
        packaged: app.router.packaged,
        playbackProfile: app.deviceContext.playbackProfile,
      };
      viewHost.appendChild(settings);
    } else if (view === 'auth') {
      const auth = document.createElement('sbc-auth-gate');
      auth.setAttribute('mode', app.targetConfig.authMode || 'email');
      viewHost.appendChild(auth);
    } else {
      const fallback = document.createElement('div');
      fallback.textContent = `Route not found: ${route.path}`;
      viewHost.appendChild(fallback);
    }

    diagEl.textContent = JSON.stringify(
      {
        app: 'best-media-software-system-ever',
        targetId: app.deviceContext.targetId,
        clientClass: app.deviceContext.clientClass,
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

  // Event-driven delegation from Web Components back to composer actions
  rootContainer.addEventListener('sbc-navigate', (e) => {
    app.router.navigate(e.detail.path);
  });
  rootContainer.addEventListener('sbc-hero-action', (e) => {
    if (e.detail.action === 'play') app.playItem(e.detail.item.id);
    else if (e.detail.action === 'details') app.openItemDetails(e.detail.item.id);
    else if (e.detail.action === 'watchlist') {
      app.store.dispatch('WATCHLIST/TOGGLE', e.detail.item);
      app.store.dispatch('NOTIFICATION/PUSH', { message: `Updated watchlist: ${e.detail.item.title}` });
    }
  });
  rootContainer.addEventListener('sbc-select-item', (e) => {
    if (e.detail.id) app.openItemDetails(e.detail.id);
  });
  rootContainer.addEventListener('sbc-details-action', (e) => {
    if (e.detail.action === 'play') app.playItem(e.detail.item.id);
    else if (e.detail.action === 'watchlist') app.store.dispatch('WATCHLIST/TOGGLE', e.detail.item);
  });
  rootContainer.addEventListener('sbc-player-action', (e) => {
    const cmd = e.detail.command;
    const cur = app.playback.getState();
    if (cmd === 'toggle-play') cur.status === 'playing' ? app.playback.pause() : app.playback.play();
    else if (cmd === 'seek-back') app.playback.seek(cur.positionSec - 10);
    else if (cmd === 'seek-forward') app.playback.seek(cur.positionSec + 10);
    else if (cmd === 'toggle-cc') app.playback.setSubtitleTrack(cur.subtitleTrack === 'off' ? 'en-US' : 'off');
    else if (cmd === 'skip') app.playback.skipActiveSegment();
    else if (cmd === 'play-next' && cur.upNextItem) app.playItem(cur.upNextItem.id);
    renderView();
  });
  rootContainer.addEventListener('sbc-search', (e) => app.searchCatalog(e.detail.query));
  rootContainer.addEventListener('sbc-profile-select', (e) => {
    app.store.dispatch('PROFILE/SELECT', e.detail.profileId);
    app.router.navigate('/');
  });
  rootContainer.addEventListener('sbc-setting-change', (e) => {
    app.store.dispatch('SETTINGS/UPDATE', { [e.detail.key]: e.detail.value });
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

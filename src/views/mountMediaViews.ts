import {
  createOpsSignalsClient,
  createSpatialDomNavigator,
  getComponentMemoryStats,
  getDefaultViewportReclaimer,
  type KeyEventLike,
  type SbcAudioMiniPlayer,
  type SbcNotificationCenter,
  type SbcSideNav,
} from 'shared-browser-client-components';
import { buildNavItems } from '../routes.ts';
import type { ComposerApp } from '../types.ts';
import { bindViewEvents } from './bindViewEvents.ts';
import { mountDevToolsAndAutomation } from './mountDevToolsAndAutomation.ts';
import {
  renderActiveView,
  teardownPlayerContext,
  type PlayerMountContext,
} from './renderActiveView.ts';

/** Shell mounting options for runtime backend switching and keyboard listener attachment. */
export interface MountMediaViewsOptions {
  onSwitchBackend?: ((nextMode: string) => void) | null;
  windowRef?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
}

export function mountMediaViews(
  app: ComposerApp,
  rootContainer: HTMLElement | null | undefined,
  {
    onSwitchBackend = null,
    windowRef = typeof window !== 'undefined' ? window : null,
  }: MountMediaViewsOptions = {},
): () => void {
  if (!rootContainer) {
    throw new TypeError('mountMediaViews requires a root DOM container.');
  }

  const inset = app.deviceContext.safeAreaInsetPx || 0;
  rootContainer.innerHTML = `
    <div class="bmsse-shell" style="padding: ${inset}px;">
      <sbc-side-nav id="bmsse-nav"></sbc-side-nav>
      <main class="bmsse-main">
        <header class="bmsse-header">
          <form id="bmsse-quick-search" class="bmsse-search-form" role="search">
            <input
              id="bmsse-quick-search-input"
              class="bmsse-search-input"
              type="search"
              placeholder="Search movies, shows, live channels..."
              aria-label="Search catalog"
            />
          </form>
          <div class="bmsse-controls">
            ${
              onSwitchBackend
                ? `<label>
                     Source:
                     <select id="bmsse-backend-select">
                       <option value="jellyfin" ${app.backend.flavor === 'jellyfin' ? 'selected' : ''}>Jellyfin Server</option>
                       <option value="ott" ${app.backend.flavor === 'ott' ? 'selected' : ''}>Streaming OTT</option>
                     </select>
                   </label>`
                : ''
            }
            <sbc-app-version></sbc-app-version>
          </div>
        </header>
        <div class="bmsse-guide-strip" id="bmsse-guide-strip">
          <span><strong>Watch immediately:</strong> Press <strong>Play Now</strong> on the featured title, click any card below, or switch between Jellyfin and OTT sources above.</span>
        </div>
        <sbc-notification-center id="bmsse-notifs"></sbc-notification-center>
        <section id="bmsse-view"></section>
        <sbc-audio-mini-player id="bmsse-audio-bar"></sbc-audio-mini-player>
        <footer class="bmsse-dev-drawer">
          <button type="button" id="bmsse-dev-toggle" class="bmsse-dev-toggle">Developer Telemetry</button>
          <div id="bmsse-dev-body" class="bmsse-dev-body">
            <pre id="diagnostics"></pre>
          </div>
        </footer>
      </main>
    </div>
  `;

  const navEl = rootContainer.querySelector('#bmsse-nav') as SbcSideNav | null;
  const notifsEl = rootContainer.querySelector('#bmsse-notifs') as SbcNotificationCenter | null;
  const viewHost = rootContainer.querySelector('#bmsse-view') as HTMLElement;
  const audioBar = rootContainer.querySelector('#bmsse-audio-bar') as SbcAudioMiniPlayer | null;
  const diagEl = rootContainer.querySelector('#diagnostics');

  const guideStrip = rootContainer.querySelector('#bmsse-guide-strip') as HTMLElement | null;
  const backendSel = rootContainer.querySelector('#bmsse-backend-select') as HTMLSelectElement | null;
  const searchForm = rootContainer.querySelector('#bmsse-quick-search') as HTMLFormElement | null;
  const searchInput = rootContainer.querySelector('#bmsse-quick-search-input') as HTMLInputElement | null;
  const devToggle = rootContainer.querySelector('#bmsse-dev-toggle') as HTMLButtonElement | null;
  const devBody = rootContainer.querySelector('#bmsse-dev-body') as HTMLElement | null;

  const onDevToggle = (): void => {
    devBody?.classList.toggle('open');
  };
  devToggle?.addEventListener('click', onDevToggle);

  const onBackendChange = (): void => {
    if (backendSel) onSwitchBackend?.(backendSel.value);
  };
  if (backendSel && onSwitchBackend) {
    backendSel.addEventListener('change', onBackendChange);
  }

  const onQuickSearch = (e: Event): void => {
    e.preventDefault();
    const q = searchInput?.value.trim() || '';
    app.router.navigate('/search');
    void app.searchCatalog(q);
  };
  searchForm?.addEventListener('submit', onQuickSearch);

  if (navEl) navEl.items = buildNavItems(app.backend.capabilities, app.i18n);
  const playerContext: PlayerMountContext = { el: null, loadedStreamUrl: null };
  const spatialNav = createSpatialDomNavigator({
    rootContainer,
    eventBus: app.eventBus,
  });

  const signalsMeta = rootContainer.ownerDocument?.querySelector?.('meta[name="ops-signals-url"]')?.getAttribute('content')?.trim();
  const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
  const opsSignals = createOpsSignalsClient({
    app: 'best-media-software-system-ever',
    targetId: app.deviceContext.targetId,
    endpointUrl: isHttps && signalsMeta ? signalsMeta : null,
    batchSize: 5,
    flushIntervalMs: 8000,
    attachBrowserListeners: isHttps,
  });

  function renderView(): void {
    const route = app.router.getCurrent();
    const state = app.store.getState();
    const view = route.matched?.view || 'home';
    const docEl = rootContainer?.ownerDocument?.documentElement;
    if (docEl) {
      docEl.dir = state.settings?.textDirection || 'ltr';
      docEl.lang = state.settings?.appLanguage || 'en-US';
    }

    if (guideStrip) guideStrip.hidden = view !== 'home';
    if (navEl) navEl.activePath = route.path;
    if (notifsEl) notifsEl.notifications = state.notifications;
    if (audioBar) audioBar.queueState = app.audioQueue.getState();

    renderActiveView({ app, view, route, state, viewHost, playerContext });
    devTools.sync();

    const memStats = getComponentMemoryStats();
    const reclaimStats = getDefaultViewportReclaimer().getStats();
    opsSignals.recordRouteView(route.path);
    opsSignals.recordMemorySnapshot({ mountedComponents: memStats.mountedCount, reclaimedRegions: reclaimStats.reclaimedCount });

    if (diagEl) {
      diagEl.textContent = JSON.stringify({
        app: 'best-media-software-system-ever', targetId: app.deviceContext.targetId,
        clientClass: app.deviceContext.clientClass, backendId: app.backend.id,
        route: route.path, view, basePath: app.router.basePath,
        publicPath: app.router.publicPath, packaged: app.router.packaged,
        inputMode: app.inputManager.getMode(),
        memory: { ...memStats, ...reclaimStats },
        opsSignals: opsSignals.getSnapshot(),
      }, null, 2);
    }
  }

  const handleKeyDown: EventListener = (event) => {
    const kb = event as KeyboardEvent;
    const keyEvent: KeyEventLike = { key: kb.key, keyCode: kb.keyCode, target: kb.target };
    const action = app.inputManager.handleKeyEvent(keyEvent)?.action;
    if (!action) return;
    if (action === 'up' || action === 'down' || action === 'left' || action === 'right') spatialNav.move(action);
    else if (action === 'back' && app.router.getCurrent().path !== '/') app.router.navigate('/');
  };

  const handlePageHide: EventListener = () => {
    teardownPlayerContext(playerContext, app);
  };
  const handlePageShow: EventListener = () => {
    app.router.resolveCurrent();
    renderView();
  };

  windowRef?.addEventListener?.('keydown', handleKeyDown);
  windowRef?.addEventListener?.('pagehide', handlePageHide);
  windowRef?.addEventListener?.('pageshow', handlePageShow);

  const devTools = mountDevToolsAndAutomation(app, rootContainer);
  const unbindEvents = bindViewEvents(app, rootContainer, renderView);
  const unsubRouter = app.router.subscribe(renderView);
  const unsubStore = app.store.subscribe(renderView);
  renderView();

  return () => {
    windowRef?.removeEventListener?.('keydown', handleKeyDown);
    windowRef?.removeEventListener?.('pagehide', handlePageHide);
    windowRef?.removeEventListener?.('pageshow', handlePageShow);
    teardownPlayerContext(playerContext, app);

    if (backendSel && onSwitchBackend) {
      backendSel.removeEventListener('change', onBackendChange);
    }
    searchForm?.removeEventListener('submit', onQuickSearch);
    devToggle?.removeEventListener('click', onDevToggle);

    opsSignals.destroy();
    devTools.teardown();
    unbindEvents();
    unsubRouter();
    unsubStore();
  };
}

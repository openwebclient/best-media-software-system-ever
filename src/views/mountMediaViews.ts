import {
  applyDeviceTargetPresentation,
  applyTheme,
  createOpsSignalsClient,
  createSpatialDomNavigator,
  getActiveTheme,
  getComponentMemoryStats,
  getDefaultViewportReclaimer,
  type KeyEventLike,
  type SbcAudioMiniPlayer,
  type SbcDevToolsOverlay,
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
import { renderShellControlsHtml } from './renderShellControls.ts';

/** Shell mounting options for runtime backend/target switching and keyboard listener attachment. */
export interface MountMediaViewsOptions {
  onSwitchBackend?: ((nextMode: string) => void) | null;
  onSwitchTarget?: ((nextTargetId: string) => void) | null;
  windowRef?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
}

export function mountMediaViews(
  app: ComposerApp,
  rootContainer: HTMLElement | null | undefined,
  {
    onSwitchBackend = null,
    onSwitchTarget = null,
    windowRef = typeof window !== 'undefined' ? window : null,
  }: MountMediaViewsOptions = {},
): () => void {
  if (!rootContainer) {
    throw new TypeError('mountMediaViews requires a root DOM container.');
  }

  const docEl = rootContainer.ownerDocument?.documentElement ?? null;
  applyTheme('midnight-cinema', undefined, docEl);
  const presentation = applyDeviceTargetPresentation(app.deviceContext, docEl);

  const navLayout =
    presentation.uiMode === 'desktop' ? 'top-bar' : presentation.uiMode === 'tv' ? 'rail' : 'drawer';

  rootContainer.innerHTML = `
    <a class="bmsse-skip-link" href="#bmsse-main">Skip to main content</a>
    <div class="bmsse-shell" data-nav-layout="${navLayout}" style="padding: ${presentation.safeAreaInsetPx}px;">
      <sbc-side-nav id="bmsse-nav" layout="${navLayout}">
        <div slot="actions" class="bmsse-nav-actions">
          <form id="bmsse-quick-search" class="bmsse-search-form" role="search">
            <input
              id="bmsse-quick-search-input"
              class="bmsse-search-input"
              type="search"
              placeholder="Search titles, live..."
              aria-label="Search catalog"
            />
          </form>
          ${renderShellControlsHtml()}
        </div>
      </sbc-side-nav>
      <main id="bmsse-main" class="bmsse-main" data-active-view="home">
        <sbc-notification-center id="bmsse-notifs"></sbc-notification-center>
        <section id="bmsse-view"></section>
        <sbc-audio-mini-player id="bmsse-audio-bar"></sbc-audio-mini-player>
        <pre id="diagnostics" class="bmsse-sr-only"></pre>
      </main>
    </div>
  `;

  const navEl = rootContainer.querySelector('#bmsse-nav') as SbcSideNav | null;
  const mainEl = rootContainer.querySelector('#bmsse-main') as HTMLElement | null;
  const notifsEl = rootContainer.querySelector('#bmsse-notifs') as SbcNotificationCenter | null;
  const viewHost = rootContainer.querySelector('#bmsse-view') as HTMLElement;
  const audioBar = rootContainer.querySelector('#bmsse-audio-bar') as SbcAudioMiniPlayer | null;

  const devToolsEl = rootContainer.querySelector('#bmsse-devtools') as SbcDevToolsOverlay | null;
  const diagEl = rootContainer.querySelector('#diagnostics');
  const searchForm = rootContainer.querySelector('#bmsse-quick-search') as HTMLFormElement | null;
  const searchInput = rootContainer.querySelector('#bmsse-quick-search-input') as HTMLInputElement | null;

  const onQuickSearch = (e: Event): void => {
    e.preventDefault();
    const q = searchInput?.value.trim() || '';
    app.router.navigate('/search');
    void app.searchCatalog(q);
  };
  searchForm?.addEventListener('submit', onQuickSearch);

  if (navEl) navEl.items = buildNavItems(app.backend.capabilities, app.i18n);
  const playerContext: PlayerMountContext = { el: null, loadedStreamUrl: null };
  const spatialNav = createSpatialDomNavigator({ rootContainer, eventBus: app.eventBus });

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

  const devTools = mountDevToolsAndAutomation(app, rootContainer, {
    overlayEl: devToolsEl,
    getCapabilitySummary: () => `${presentation.summary} · ${app.backend.label ?? app.backend.id}`,
    getTelemetrySnapshot: () => ({
      uiMode: presentation.uiMode,
      theme: getActiveTheme().id,
      memory: { ...getComponentMemoryStats(), ...getDefaultViewportReclaimer().getStats() },
      opsSignals: opsSignals.getSnapshot(),
    }),
    onSelectTheme: (themeId) => {
      const t = applyTheme(themeId, undefined, docEl);
      app.store.dispatch('NOTIFICATION/PUSH', { message: `Theme: ${t.label}` });
    },
    onSelectTarget: onSwitchTarget,
    onSelectBackend: onSwitchBackend,
    onToggleOpen: (open, overlay) => {
      spatialNav.setFocusTrap(open ? overlay.shadowRoot : null);
    },
  });

  function renderView(): void {
    const route = app.router.getCurrent();
    const state = app.store.getState();
    const view = route.matched?.view || 'home';

    if (docEl) {
      docEl.dir = state.settings?.textDirection || 'ltr';
      docEl.lang = state.settings?.appLanguage || 'en-US';
    }

    if (navEl) {
      navEl.setAttribute?.('layout', navLayout);
      navEl.collapsible = presentation.uiMode === 'mobile';
      navEl.activePath = route.path;
    }
    mainEl?.setAttribute?.('data-active-view', view);
    if (notifsEl) notifsEl.notifications = state.notifications;
    if (audioBar) audioBar.queueState = app.audioQueue.getState();

    renderActiveView({ app, view, route, state, viewHost, playerContext });
    opsSignals.recordRouteView(route.path);

    const memStats = getComponentMemoryStats();
    const reclaimStats = getDefaultViewportReclaimer().getStats();
    opsSignals.recordMemorySnapshot({ mountedComponents: memStats.mountedCount, reclaimedRegions: reclaimStats.reclaimedCount });

    if (diagEl) {
      diagEl.textContent = JSON.stringify({
        app: 'best-media-software-system-ever', targetId: app.deviceContext.targetId,
        backendId: app.backend.id, route: route.path, view,
      }, null, 2);
    }
    devTools.sync();
  }

  const handleKeyDown: EventListener = (event) => {
    const kb = event as KeyboardEvent;
    if (kb.defaultPrevented) return;

    const origin = ((typeof kb.composedPath === 'function' ? kb.composedPath()[0] : null) ?? kb.target) as HTMLElement | null;
    const tag = (origin?.tagName || '').toUpperCase();
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(origin?.isContentEditable);

    if (kb.key === '/' && !kb.metaKey && !kb.ctrlKey && !kb.altKey && !isTyping) {
      kb.preventDefault?.();
      if (app.router.getCurrent().path !== '/search') app.router.navigate('/search');
      return;
    }

    if ((kb.key === 'F2' || (kb.shiftKey && kb.key.toLowerCase() === 'd')) && !isTyping) {
      kb.preventDefault?.();
      devTools.toggle();
      return;
    }

    if (kb.key === 'Escape' && navEl?.menuOpen) {
      kb.preventDefault?.();
      navEl.closeMenu();
      return;
    }

    if (kb.key === 'Escape' && devTools.isOpen()) {
      kb.preventDefault?.();
      devTools.close();
      return;
    }

    if (isTyping) return;
    const keyEvent: KeyEventLike = { key: kb.key, keyCode: kb.keyCode, target: origin };
    const action = app.inputManager.handleKeyEvent(keyEvent)?.action;
    if (!action) return;

    if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
      kb.preventDefault?.();
      spatialNav.move(action);
    } else if (action === 'back') {
      if (devTools.isOpen()) devTools.close();
      else if (app.router.getCurrent().path !== '/') app.router.navigate('/');
    }
  };

  const handlePageHide: EventListener = () => teardownPlayerContext(playerContext, app);
  const handlePageShow: EventListener = () => {
    app.router.resolveCurrent();
    renderView();
  };

  windowRef?.addEventListener?.('keydown', handleKeyDown);
  windowRef?.addEventListener?.('pagehide', handlePageHide);
  windowRef?.addEventListener?.('pageshow', handlePageShow);

  const unbindEvents = bindViewEvents(app, rootContainer, renderView);
  const unsubRouter = app.router.subscribe(renderView);
  const unsubStore = app.store.subscribe(renderView);
  renderView();

  return () => {
    windowRef?.removeEventListener?.('keydown', handleKeyDown);
    windowRef?.removeEventListener?.('pagehide', handlePageHide);
    windowRef?.removeEventListener?.('pageshow', handlePageShow);
    teardownPlayerContext(playerContext, app);
    searchForm?.removeEventListener('submit', onQuickSearch);

    opsSignals.destroy();
    devTools.teardown();
    unbindEvents();
    unsubRouter();
    unsubStore();
  };
}

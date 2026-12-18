import {
  applyDeviceTargetPresentation, applyTheme, createOpsSignalsClient, createSpatialDomNavigator,
  getActiveTheme, getComponentMemoryStats, getDefaultViewportReclaimer,
  type SbcAudioMiniPlayer, type SbcDevToolsOverlay, type SbcNotificationCenter, type SbcSideNav,
} from 'shared-browser-client-components';
import { buildNavItems } from '../routes.ts';
import type { ComposerApp } from '../types.ts';
import { bindViewEvents } from './bindViewEvents.ts';
import { bindContainerDisplayMatrix, type ResolvedDisplayLayout } from './displayMatrix.ts';
import { createShellKeyHandler, pushNotification } from './eventBinder.ts';
import { mountDevToolsAndAutomation } from './mountDevToolsAndAutomation.ts';
import { renderActiveView, teardownPlayerContext, type PlayerMountContext } from './renderActiveView.ts';

/** Shell mounting options for runtime backend/target switching and keyboard listener attachment. */
export interface MountMediaViewsOptions {
  onSwitchBackend?: ((nextMode: string) => void) | null;
  onSwitchTarget?: ((nextTargetId: string) => void) | null;
  windowRef?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
}

const APP_ID = 'best-media-software-system-ever';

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

  rootContainer.innerHTML = `<a class="bmsse-skip-link" href="#bmsse-main">Skip to main content</a><div class="bmsse-shell" style="padding: ${presentation.safeAreaInsetPx}px;"><sbc-side-nav id="bmsse-nav"><div slot="actions" class="bmsse-nav-actions"><form id="bmsse-quick-search" class="bmsse-search-form" role="search"><input id="bmsse-quick-search-input" class="bmsse-search-input" type="search" placeholder="Search titles, live..." aria-label="Search catalog" /></form><span class="bmsse-sr-only"><sbc-app-version></sbc-app-version></span><sbc-devtools-overlay id="bmsse-devtools" compact></sbc-devtools-overlay></div></sbc-side-nav><main id="bmsse-main" class="bmsse-main" data-active-view="home"><sbc-notification-center id="bmsse-notifs"></sbc-notification-center><section id="bmsse-view"></section><sbc-audio-mini-player id="bmsse-audio-bar"></sbc-audio-mini-player><pre id="diagnostics" class="bmsse-sr-only"></pre></main></div>`;

  const q = <T extends Element>(sel: string): T | null => rootContainer.querySelector(sel) as T | null;
  const shellEl = q<HTMLElement>('.bmsse-shell') ?? rootContainer;
  const navEl = q<SbcSideNav>('#bmsse-nav');
  const mainEl = q<HTMLElement>('#bmsse-main');
  const notifsEl = q<SbcNotificationCenter>('#bmsse-notifs');
  const viewHost = q<HTMLElement>('#bmsse-view') as HTMLElement;

  const syncLayout = (l: ResolvedDisplayLayout): void => {
    shellEl.setAttribute?.('data-nav-layout', l.sideNavLayout);
    if (navEl) { navEl.setAttribute?.('layout', l.sideNavLayout); navEl.collapsible = l.sideNavLayout === 'drawer'; }
  };
  const strictFlag = app.featureFlags.getAll()['displayMatrix.strictBinding'];
  const displayMatrix = bindContainerDisplayMatrix(shellEl, app.deviceContext, syncLayout, {
    strictBinding: typeof strictFlag === 'boolean' ? strictFlag : undefined, windowRef,
  });

  const audioBar = q<SbcAudioMiniPlayer>('#bmsse-audio-bar');
  const devToolsEl = q<SbcDevToolsOverlay>('#bmsse-devtools');
  const diagEl = q('#diagnostics');
  const searchForm = q<HTMLFormElement>('#bmsse-quick-search');
  const searchInput = q<HTMLInputElement>('#bmsse-quick-search-input');

  const onQuickSearch = (e: Event): void => {
    e.preventDefault();
    app.router.navigate('/search');
    void app.searchCatalog(searchInput?.value.trim() || '');
  };
  searchForm?.addEventListener('submit', onQuickSearch);

  if (navEl) navEl.items = buildNavItems(app.backend.capabilities, app.i18n);
  const playerContext: PlayerMountContext = { el: null, loadedStreamUrl: null };
  const spatialNav = createSpatialDomNavigator({ rootContainer, eventBus: app.eventBus });
  const getMem = () => ({ ...getComponentMemoryStats(), ...getDefaultViewportReclaimer().getStats() });

  const signalsMeta = rootContainer.ownerDocument?.querySelector?.('meta[name="ops-signals-url"]')?.getAttribute('content')?.trim();
  const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
  const opsSignals = createOpsSignalsClient({
    app: APP_ID, targetId: app.deviceContext.targetId,
    endpointUrl: isHttps && signalsMeta ? signalsMeta : null,
    batchSize: 5, flushIntervalMs: 8000, attachBrowserListeners: isHttps,
  });

  const devTools = mountDevToolsAndAutomation(app, rootContainer, {
    overlayEl: devToolsEl,
    getCapabilitySummary: () => `${presentation.summary} · ${app.backend.label ?? app.backend.id}`,
    getTelemetrySnapshot: () => ({
      uiMode: presentation.uiMode, theme: getActiveTheme().id, memory: getMem(), opsSignals: opsSignals.getSnapshot(),
    }),
    onSelectTheme: (themeId) => { pushNotification(app, `Theme: ${applyTheme(themeId, undefined, docEl).label}`); },
    onSelectTarget: onSwitchTarget, onSelectBackend: onSwitchBackend,
    onToggleOpen: (open, overlay) => { spatialNav.setFocusTrap(open ? overlay.shadowRoot : null); },
    onFlagToggle: (key, val) => { if (key === 'displayMatrix.strictBinding') displayMatrix.setStrictBinding(Boolean(val)); },
  });

  function renderView(): void {
    const route = app.router.getCurrent();
    const state = app.store.getState();
    const view = route.matched?.view || 'home';

    if (docEl) {
      docEl.dir = state.settings?.textDirection || 'ltr';
      docEl.lang = state.settings?.appLanguage || 'en-US';
    }
    if (navEl) { syncLayout(displayMatrix.getCurrent()); navEl.activePath = route.path; }

    mainEl?.setAttribute?.('data-active-view', view);
    if (notifsEl) notifsEl.notifications = state.notifications;
    if (audioBar) audioBar.queueState = app.audioQueue.getState();

    renderActiveView({ app, view, route, state, viewHost, playerContext });
    opsSignals.recordRouteView(route.path);

    const mem = getMem();
    opsSignals.recordMemorySnapshot({ mountedComponents: mem.mountedCount, reclaimedRegions: mem.reclaimedCount });

    if (diagEl) {
      diagEl.textContent = JSON.stringify({
        app: APP_ID, targetId: app.deviceContext.targetId, backendId: app.backend.id, route: route.path, view,
      }, null, 2);
    }
    devTools.sync();
  }

  const winListeners: ReadonlyArray<readonly [string, EventListener]> = [
    ['keydown', createShellKeyHandler({ app, navEl, devTools, spatialNav })],
    ['pagehide', () => teardownPlayerContext(playerContext, app)],
    ['pageshow', () => { app.router.resolveCurrent(); renderView(); }],
  ];
  for (const [ev, fn] of winListeners) windowRef?.addEventListener?.(ev, fn);

  const unbindEvents = bindViewEvents(app, rootContainer, renderView);
  const unsubRouter = app.router.subscribe(renderView);
  const unsubStore = app.store.subscribe(renderView);
  renderView();

  return () => {
    for (const [ev, fn] of winListeners) windowRef?.removeEventListener?.(ev, fn);
    teardownPlayerContext(playerContext, app);
    searchForm?.removeEventListener('submit', onQuickSearch);

    opsSignals.destroy();
    displayMatrix.cleanup();
    devTools.teardown();
    unbindEvents();
    unsubRouter();
    unsubStore();
  };
}

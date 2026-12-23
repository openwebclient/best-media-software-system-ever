import * as sbc from 'shared-browser-client-components';
import type { SbcAudioMiniPlayer, SbcDevToolsOverlay, SbcNotificationCenter, SbcSideNav } from 'shared-browser-client-components';
import { buildNavItems } from '../routes.ts';
import { selectActiveProfile } from '../selectors/index.ts';
import type { ComposerApp } from '../types.ts';
import { bindViewEvents } from './bindViewEvents.ts';
import { bindContainerDisplayMatrix, type ResolvedDisplayLayout } from './displayMatrix.ts';
import { createShellKeyHandler, pushNotification } from './eventBinder.ts';
import { mountDevToolsAndAutomation } from './mountDevToolsAndAutomation.ts';
import { renderActiveView, teardownHostVideos, teardownPlayerContext, type PlayerMountContext } from './renderActiveView.ts';
import { mountMediaSurfaceChrome, renderMediaShellHtml } from './renderMediaShellHtml.ts';

/** Shell mounting options for runtime backend/target switching and keyboard listener attachment. */
export interface MountMediaViewsOptions {
  onSwitchBackend?: ((nextMode: string) => void) | null;
  onSwitchTarget?: ((nextTargetId: string) => void) | null;
  windowRef?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
}

const APP_ID = 'best-media-software-system-ever';

/** Mounts the zero-framework OpenClient Media shell, Display Matrix, spatial/pointer modality bindings, and route render loop. */
export function mountMediaViews(
  app: ComposerApp,
  rootContainer: HTMLElement | null | undefined,
  { onSwitchBackend = null, onSwitchTarget = null, windowRef = typeof window !== 'undefined' ? window : null }: MountMediaViewsOptions = {},
): () => void {
  if (!rootContainer) throw new TypeError('mountMediaViews requires a root DOM container.');

  const docEl = rootContainer.ownerDocument?.documentElement ?? null;
  const pres = sbc.applyDeviceTargetPresentation(app.deviceContext, docEl);

  rootContainer.innerHTML = renderMediaShellHtml(pres.safeAreaInsetPx);

  const q = <T extends Element>(sel: string): T | null => rootContainer.querySelector(sel) as T | null;
  const shellEl = q<HTMLElement>('.bmsse-shell') ?? rootContainer, navEl = q<SbcSideNav>('#bmsse-nav');
  const mainEl = q<HTMLElement>('#bmsse-main'), notifsEl = q<SbcNotificationCenter>('#bmsse-notifs');
  const viewHost = q<HTMLElement>('#bmsse-view') as HTMLElement, audioBar = q<SbcAudioMiniPlayer>('#bmsse-audio-bar');
  const diagEl = q('#diagnostics'), themeBtn = q<HTMLButtonElement>('#theme-toggle');

  const syncLayout = (l: ResolvedDisplayLayout): void => {
    shellEl.setAttribute?.('data-nav-layout', l.sideNavLayout);
    if (navEl) { navEl.setAttribute?.('layout', l.sideNavLayout); navEl.collapsible = l.sideNavLayout === 'drawer'; }
  };
  const strictFlag = app.featureFlags.getAll()['displayMatrix.strictBinding'];
  const displayMatrix = bindContainerDisplayMatrix(shellEl, app.deviceContext, syncLayout, {
    strictBinding: typeof strictFlag === 'boolean' ? strictFlag : undefined, windowRef,
  });

  const setTheme = (t: string): void => {
    docEl?.setAttribute?.('data-theme', t);
    themeBtn?.setAttribute?.('aria-pressed', String(t === 'light'));
    sbc.applyTheme(sbc.getActiveTheme().id, undefined, docEl);
  };
  setTheme(docEl?.getAttribute?.('data-theme') || 'dark');

  if (navEl) navEl.items = buildNavItems(app.backend.capabilities, app.i18n);
  const playerContext: PlayerMountContext = { el: null, loadedStreamUrl: null };
  const spatialNav = sbc.createSpatialDomNavigator({ rootContainer, eventBus: app.eventBus });
  const unbindModality = typeof rootContainer.ownerDocument?.addEventListener === 'function'
    ? sbc.bindInputModalityDom({ targetDocument: rootContainer.ownerDocument, inputManager: app.inputManager, eventBus: app.eventBus })
    : null;
  const getMem = () => ({ ...sbc.getComponentMemoryStats(), ...sbc.getDefaultViewportReclaimer().getStats() });

  const sig = rootContainer.ownerDocument?.querySelector?.('meta[name="ops-signals-url"]')?.getAttribute('content')?.trim();
  const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
  const opsSignals = sbc.createOpsSignalsClient({
    app: APP_ID, targetId: app.deviceContext.targetId, endpointUrl: isHttps && sig ? sig : null,
    batchSize: 5, flushIntervalMs: 8000, attachBrowserListeners: isHttps,
  });

  const devTools = mountDevToolsAndAutomation(app, rootContainer, {
    overlayEl: q<SbcDevToolsOverlay>('#bmsse-devtools'), displayMatrix, shellEl,
    getCapabilitySummary: () => `${pres.summary} · ${app.backend.label ?? app.backend.id}`,
    getTelemetrySnapshot: () => ({ uiMode: pres.uiMode, theme: sbc.getActiveTheme().id, memory: getMem(), opsSignals: opsSignals.getSnapshot() }),
    onSelectTheme: (id) => { pushNotification(app, `Theme: ${sbc.applyTheme(id, undefined, docEl).label}`); },
    onSelectTarget: onSwitchTarget, onSelectBackend: onSwitchBackend,
    onToggleOpen: (open, ov) => { spatialNav.setFocusTrap(open ? ov.shadowRoot : null); },
    onFlagToggle: (key, val) => { if (key === 'displayMatrix.strictBinding') displayMatrix.setStrictBinding(Boolean(val)); },
  });

  const mediaGlossaryDict = mountMediaSurfaceChrome(rootContainer, app, () => devTools.toggle());

  function renderView(): void {
    const route = app.router.getCurrent(), state = app.store.getState(), view = route.matched?.view || 'home';
    if (docEl) { docEl.dir = state.settings?.textDirection || 'ltr'; docEl.lang = state.settings?.appLanguage || 'en-US'; }
    if (navEl) {
      syncLayout(displayMatrix.getCurrent());
      navEl.activePath = route.path.startsWith('/items/') || route.path.startsWith('/watch/') ? '/browse' : route.path;
      const prof = selectActiveProfile(state), label = String(prof?.['name'] || 'Guest');
      navEl.profile = { label, initials: label.slice(0, 2).toUpperCase(), path: '/profiles' };
    }

    mainEl?.setAttribute?.('data-active-view', view);
    if (notifsEl) notifsEl.notifications = state.notifications;
    if (audioBar) audioBar.queueState = app.audioQueue.getState();

    renderActiveView({ app, view, route, state, viewHost, playerContext });
    if (mediaGlossaryDict) {
      sbc.bindGlossaryTooltips(viewHost, mediaGlossaryDict, {
        autoAnnotate: true,
        hoverOpenDelayMs: 220,
        hoverCloseDelayMs: 140,
      });
    }

    opsSignals.recordRouteView(route.path);
    const mem = getMem();
    opsSignals.recordMemorySnapshot({ mountedComponents: mem.mountedCount, reclaimedRegions: mem.reclaimedCount });
    if (diagEl) diagEl.textContent = JSON.stringify({ app: APP_ID, targetId: app.deviceContext.targetId, backendId: app.backend.id, route: route.path, view }, null, 2);
    devTools.sync();
  }

  const listeners: ReadonlyArray<readonly [Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null, string, EventListener]> = [
    [windowRef, 'keydown', createShellKeyHandler({ app, navEl, devTools, spatialNav })],
    [windowRef, 'pagehide', () => teardownPlayerContext(playerContext, app)],
    [windowRef, 'pageshow', () => { app.router.resolveCurrent(); renderView(); }],
    [q('#bmsse-quick-search'), 'submit', (e: Event) => { e.preventDefault(); app.router.navigate('/search'); void app.searchCatalog(q<HTMLInputElement>('#bmsse-quick-search-input')?.value.trim() || ''); }],
    [themeBtn, 'click', () => { const t = docEl?.getAttribute?.('data-theme') === 'light' ? 'dark' : 'light'; setTheme(t); try { localStorage.setItem('openclient-theme', t); } catch { return; } }],
  ];
  for (const [el, ev, fn] of listeners) el?.addEventListener?.(ev, fn);

  const unbindEvents = bindViewEvents(app, rootContainer, renderView);
  const unsubRouter = app.router.subscribe(renderView), unsubStore = app.store.subscribe(renderView);
  renderView();

  return () => {
    for (const [el, ev, fn] of listeners) el?.removeEventListener?.(ev, fn);
    teardownPlayerContext(playerContext, app);
    teardownHostVideos(viewHost);

    opsSignals.destroy();
    displayMatrix.cleanup();
    devTools.teardown();

    unbindModality?.();
    unbindEvents();
    unsubRouter();
    unsubStore();
  };
}

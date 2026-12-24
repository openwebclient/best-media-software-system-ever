import * as sbc from 'shared-browser-client-components';
import type { SbcAudioMiniPlayer, SbcDevToolsOverlay, SbcGuidedTour, SbcLayoutInspector, SbcNotificationCenter, SbcPersonaLens, SbcSearchView, SbcSideNav } from 'shared-browser-client-components';
import { buildNavItems } from '../routes.ts';
import { selectActiveProfile } from '../selectors/index.ts';
import type { ComposerApp } from '../types.ts';
import { bindViewEvents } from './bindViewEvents.ts';
import { bindContainerDisplayMatrix, type DisplayLayoutMode } from './displayMatrix.ts';
import { createShellKeyHandler, pushNotification } from './eventBinder.ts';
import { mountDevToolsAndAutomation } from './mountDevToolsAndAutomation.ts';
import { renderActiveView, teardownHostVideos, teardownPlayerContext, type PlayerMountContext } from './renderActiveView.ts';
import { mountMediaSurfaceChrome, renderMediaShellHtml } from './renderMediaShellHtml.ts';
import { applyComposerDisplayTheme, buildComposerLayoutControl, handleNavUtilityAction, isPlayheadOnlyTick, repositionHomeTourSlot, resolveComposerNavActivePath, syncShellDisplayLayout } from './shellChromeHelpers.ts';

/** Shell mounting options for runtime backend/target switching and keyboard listener attachment. */
export interface MountMediaViewsOptions {
  onSwitchBackend?: ((nextMode: string) => void) | null;
  onSwitchTarget?: ((nextTargetId: string) => void) | null;
  windowRef?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
}

const APP_ID = 'best-media-software-system-ever';

/** Mounts the zero-framework OpenClient Media shell, Display Matrix, shared Lab/Inspector chrome, and route render loop. */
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
  const diagEl = q('#diagnostics'), layoutInspectorEl = q<SbcLayoutInspector>('#bmsse-layout-inspector');
  const tourSlot = q<HTMLElement>('#bmsse-tour-slot'), tourEl = q<SbcGuidedTour>('#bmsse-guided-tour'), personaEl = q<SbcPersonaLens>('#bmsse-persona-lens');

  const strictFlag = app.featureFlags.getAll()['displayMatrix.strictBinding'];
  const displayMatrix = bindContainerDisplayMatrix(shellEl, app.deviceContext, (l) => syncShellDisplayLayout(shellEl, navEl, l), {
    strictBinding: typeof strictFlag === 'boolean' ? strictFlag : undefined, windowRef,
  });
  layoutInspectorEl?.attachController?.(displayMatrix.rawController, shellEl);
  applyComposerDisplayTheme(docEl, docEl?.getAttribute?.('data-theme') === 'light' ? 'light' : 'dark');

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
    getLayoutControl: () => buildComposerLayoutControl(displayMatrix),
    getTelemetrySnapshot: () => ({ uiMode: pres.uiMode, theme: sbc.getActiveTheme().id, memory: getMem(), opsSignals: opsSignals.getSnapshot() }),
    onSelectTheme: (id) => { pushNotification(app, `Theme: ${sbc.applyTheme(id, undefined, docEl).label}`); },
    onSelectTarget: onSwitchTarget, onSelectBackend: onSwitchBackend,
    onToggleOpen: (open, ov) => { spatialNav.setFocusTrap(open ? ov.shadowRoot : null); syncUtilityState(); },
    onFlagToggle: (key, val) => { if (key === 'displayMatrix.strictBinding') displayMatrix.setStrictBinding(Boolean(val)); },
    onToggleLayoutStrict: (enabled) => { displayMatrix.setStrictBinding(enabled); renderView(); },
    onSelectLayoutMode: (m) => { if (m === 'auto') displayMatrix.setStrictBinding(true); else displayMatrix.setOverrideMode(m as DisplayLayoutMode); renderView(); },
    onSelectLayoutScale: (s) => { displayMatrix.setOverrideScale(s); renderView(); },
  });

  const syncUtilityState = (): void => {
    if (!navEl) return;
    navEl.utilityState = { enabled: true, themeMode: docEl?.getAttribute?.('data-theme') === 'light' ? 'light' : 'dark', inspectorOpen: Boolean(layoutInspectorEl?.open), devToolsOpen: devTools.isOpen() };
  };

  const mediaGlossaryDict = mountMediaSurfaceChrome(rootContainer, app, {
    openInspector: () => { if (devTools.isOpen()) devTools.close(); if (layoutInspectorEl) layoutInspectorEl.open = true; syncUtilityState(); },
    expandPersona: () => { if (!personaEl) return; personaEl.expanded = true; personaEl.scrollIntoView?.({ behavior: 'smooth', block: 'center' }); personaEl.focus?.(); },
  });

  let lastSectionPath = '/', lastRenderedState: ReturnType<typeof app.store.getState> | null = null, lastRoutePath = '', lastRecordedRoute = '';

  function renderView(fromStoreTick = false): void {
    const route = app.router.getCurrent(), state = app.store.getState(), view = route.matched?.view || 'home';
    if (fromStoreTick && route.path === lastRoutePath && view === 'player' && playerContext.el && viewHost.contains(playerContext.el) && isPlayheadOnlyTick(lastRenderedState, state)) {
      lastRenderedState = state;
      if (devTools.isOpen()) devTools.sync();
      return;
    }
    lastRenderedState = state;
    lastRoutePath = route.path;

    if (docEl) { docEl.dir = state.settings?.textDirection || 'ltr'; docEl.lang = state.settings?.appLanguage || 'en-US'; }

    if (navEl) {
      syncShellDisplayLayout(shellEl, navEl, displayMatrix.getCurrent());
      const navCtx = resolveComposerNavActivePath(route, app, lastSectionPath);
      lastSectionPath = navCtx.nextSectionPath;
      navEl.activePath = navCtx.activePath;

      const prof = selectActiveProfile(state), label = String(prof?.['name'] || 'Guest');
      navEl.profile = { label, initials: label.slice(0, 2).toUpperCase(), path: '/profiles' };
      syncUtilityState();
    }

    mainEl?.setAttribute?.('data-active-view', view);
    if (notifsEl) notifsEl.notifications = state.notifications;
    if (audioBar) audioBar.queueState = app.audioQueue.getState();

    if (tourSlot && mainEl && tourSlot.parentNode === viewHost) mainEl.insertBefore?.(tourSlot, viewHost);
    const mountedNewDom = renderActiveView({ app, view, route, state, viewHost, playerContext });
    repositionHomeTourSlot(view, viewHost, tourSlot);

    if (mediaGlossaryDict && mountedNewDom) sbc.bindGlossaryTooltips(viewHost, mediaGlossaryDict, { autoAnnotate: true, hoverOpenDelayMs: 220, hoverCloseDelayMs: 140 });
    if (route.path !== lastRecordedRoute) {
      lastRecordedRoute = route.path;
      opsSignals.recordRouteView(route.path);
      const mem = getMem();
      opsSignals.recordMemorySnapshot({ mountedComponents: mem.mountedCount, reclaimedRegions: mem.reclaimedCount });
    }
    if (diagEl) diagEl.textContent = JSON.stringify({ app: APP_ID, targetId: app.deviceContext.targetId, backendId: app.backend.id, route: route.path, view }, null, 2);
    devTools.sync();
  }

  const onNavUtility: EventListener = (ev) => { handleNavUtilityAction((ev as CustomEvent<{ action?: string }>).detail?.action, { docEl, layoutInspectorEl, devTools, tourEl, renderView }); };
  const onInspectorEvent: EventListener = () => { syncShellDisplayLayout(shellEl, navEl, displayMatrix.refresh()); tourEl?.completeStep?.('inspector'); syncUtilityState(); devTools.sync(); };

  const listeners: ReadonlyArray<readonly [Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null, string, EventListener]> = [
    [windowRef, 'keydown', createShellKeyHandler({ app, navEl, devTools, spatialNav, layoutInspectorEl, onSearchShortcut: () => { queueMicrotask(() => { viewHost.querySelector?.<SbcSearchView>('sbc-search-view')?.focusInput?.(); }); } })],
    [windowRef, 'pagehide', () => teardownPlayerContext(playerContext, app)],
    [windowRef, 'pageshow', () => { app.router.resolveCurrent(); renderView(); }],
    [rootContainer, 'sbc-nav-utility', onNavUtility], [rootContainer, 'sbc-layout-inspector-change', onInspectorEvent], [rootContainer, 'sbc-layout-inspector-toggle', syncUtilityState],
  ];
  for (const [el, ev, fn] of listeners) el?.addEventListener?.(ev, fn);

  const unbindEvents = bindViewEvents(app, rootContainer, () => renderView(false));
  const unsubRouter = app.router.subscribe(() => renderView(false)), unsubStore = app.store.subscribe(() => renderView(true));
  renderView(false);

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

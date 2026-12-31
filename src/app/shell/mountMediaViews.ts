import {
  createStandardShellEventBinder,
  mountOpenClientShell,
} from '@openwebclient/app-kit/app';
import { isAppViewId, type AppViewId } from '@openwebclient/app-kit/routing';
import { getDefaultViewportReclaimer } from '@openwebclient/core';
import { bindInputModalityDom, createSpatialDomNavigator } from '@openwebclient/platform';
import type { SbcSearchView } from '@openwebclient/ui-catalog';
import { bindGlossaryTooltips, createNotificationAutoDismiss } from '@openwebclient/ui-chrome';
import { renderAppShellMarkup } from '@openwebclient/ui-chrome/shell';
import { getComponentMemoryStats } from '@openwebclient/ui-kit';
import * as tok from '@openwebclient/ui-tokens';
import { SBC_EVENTS } from '@openwebclient/ui-tokens/events';
import { SBC_TAGS } from '@openwebclient/ui-tokens/tags';
import type { ViewRendererContext } from '../../components/index.ts';
import { assertNavItemsCoveredByRoutes, buildNavItems } from '../navItems.ts';
import {
  areComposerComponentsLoadedForView,
  ensureComposerComponentsForView,
} from '../lazyComponentGroups.ts';
import { APP_ROUTE_METADATA, getCachedViewRenderer, loadViewRenderer } from '../composerRoutes.ts';
import { selectActiveProfile, selectStoreState } from '#selectors';
import type { ComposerApp, ComposerState, MountMediaViewsOptions, PlayerMountContext } from '#types';
import { readOptString } from '#utils';
import { bindViewEvents } from '../controllers/bindViewEvents.ts';
import { bindMobileTouchGestures, lockPlaybackOrientation } from '../controllers/mobileTouchGestures.ts';
import { bindContainerDisplayMatrix } from '../theme/displayMatrix.ts';
import { createShellKeyHandler, pushNotification } from '../controllers/eventBinder.ts';
import { mountDevToolsAndAutomation } from './mountDevToolsAndAutomation.ts';
import { createComposerOpsSignals, ensureMediaShellStyles, mountMediaSurfaceChrome, queryComposerShellRefs, syncAudioMiniPlayerBar } from './mountShellHelpers.ts';
import { teardownHostVideos, teardownPlayerContext } from './renderActiveView.ts';
import {
  applyComposerDisplayTheme, buildComposerLayoutControl, COMPOSER_LAYOUT_MODES, handleNavUtilityAction,
  isPlayheadOnlyTick, readThemeMode, repositionHomeTourSlot, resolveComposerNavActivePath, syncShellDisplayLayout, syncThemeFavicon,
} from './shellChromeHelpers.ts';

export type { MountMediaViewsOptions } from '#types';

const APP_ID = 'best-media-software-system-ever';

const wrapView = (view: string, fn: (ctx: ViewRendererContext) => void) => ({
  mount: (host: HTMLElement, ctx: ViewRendererContext) => { if (view !== 'player') host.innerHTML = ''; fn(ctx); },
});

/** Mounts the zero-framework OpenClient Media shell, Display Matrix, shared Lab/Inspector chrome, and route render loop. */
export const mountMediaViews = (
  app: ComposerApp,
  rootContainer: HTMLElement | null | undefined,
  { onSwitchBackend = null, onSwitchTarget = null, onConnectJellyfin = null, onDisconnectJellyfin = null, windowRef = typeof window < 'u' ? window : null }: MountMediaViewsOptions = {},
): () => void => {
  if (!rootContainer) throw new TypeError('root DOM container');
  const doc = rootContainer.ownerDocument;
  ensureMediaShellStyles(doc);
  const pres = tok.applyDeviceTargetPresentation(app.deviceContext, doc?.documentElement ?? null);
  rootContainer.innerHTML = renderAppShellMarkup({
    safeAreaInsetPx: pres.safeAreaInsetPx,
    classPrefix: 'bmsse',
    viewHostId: 'openclient-view-host',
  });

  const { docEl, shellEl, navEl, mainEl, viewHost, layoutInspectorEl, tourSlot, tourEl, notifsEl, audioBar, diagEl, personaEl, overlayEl } = queryComposerShellRefs(rootContainer);
  shellEl.style?.setProperty?.('--sbc-safe-area-inset', `${pres.safeAreaInsetPx}px`);

  const strictFlag = app.featureFlags.getAll()['displayMatrix.strictBinding'];
  const displayMatrix = bindContainerDisplayMatrix(shellEl, app.deviceContext, (l) => syncShellDisplayLayout(shellEl, navEl, l), {
    ...(typeof strictFlag === 'boolean' ? { strictBinding: strictFlag } : {}),
    windowRef,
  });

  layoutInspectorEl?.attachController?.(displayMatrix.rawController, shellEl);
  applyComposerDisplayTheme(docEl, readThemeMode(docEl));
  const navItems = buildNavItems(app.backend.capabilities, app.i18n);
  assertNavItemsCoveredByRoutes(navItems, APP_ROUTE_METADATA);
  if (navEl) navEl.items = navItems;

  const playerContext: PlayerMountContext = { el: null, loadedStreamUrl: null };
  const spatialNav = createSpatialDomNavigator({ rootContainer, eventBus: app.eventBus });
  const unbindModality = typeof doc?.addEventListener === 'function' ? bindInputModalityDom({ targetDocument: doc, inputManager: app.inputManager, eventBus: app.eventBus }) : null;
  const notificationAutoDismiss = createNotificationAutoDismiss({ ms: app.notificationAutoDismissMs, dismiss: (id) => { app.store.dispatch('NOTIFICATION/DISMISS', id); } });
  const rerender = (): void => renderView(false);
  const setLayout = (fn: () => void): void => { fn(); rerender(); };

  const getMem = () => ({ ...getComponentMemoryStats(), ...getDefaultViewportReclaimer().getStats() });
  const opsSignals = createComposerOpsSignals(APP_ID, app, rootContainer);
  const getUtility = () => ({ themeMode: readThemeMode(docEl), inspectorOpen: Boolean(layoutInspectorEl?.open), devToolsOpen: devTools.isOpen() });
  const profileName = (s: ComposerState): string => String(selectActiveProfile(s)?.['name'] || 'Guest');
  const syncUtilityState = (): void => { if (navEl) navEl.utilityState = { enabled: true, ...getUtility() }; };

  const devTools = mountDevToolsAndAutomation(app, rootContainer, {
    overlayEl, displayMatrix, shellEl,
    getCapabilitySummary: () => `${pres.summary} · ${app.backend.label ?? app.backend.id}`,
    getLayoutControl: () => buildComposerLayoutControl(displayMatrix),
    getTelemetrySnapshot: () => ({ uiMode: pres.uiMode, theme: tok.getActiveTheme().id, memory: getMem(), opsSignals: opsSignals.getSnapshot() }),
    onSelectTheme: (id) => { const t = tok.applyTheme(id, undefined, docEl); syncThemeFavicon(t.palette, doc); pushNotification(app, `Theme: ${t.label}`); },
    onSelectTarget: onSwitchTarget, onSelectBackend: onSwitchBackend,
    onToggleOpen: (open, ov) => { spatialNav.setFocusTrap(open ? ov.shadowRoot : null); syncUtilityState(); },
    onFlagToggle: (key, val) => { if (key === 'displayMatrix.strictBinding') displayMatrix.setStrictBinding(Boolean(val)); },
    onToggleLayoutStrict: (enabled) => setLayout(() => displayMatrix.setStrictBinding(enabled)),
    onSelectLayoutMode: (m) => setLayout(() => {
      const hit = COMPOSER_LAYOUT_MODES.find((x) => x.id === m);
      if (hit) hit.id === 'auto' ? displayMatrix.setStrictBinding(true) : displayMatrix.setOverrideMode(hit.id);
    }),
    onSelectLayoutScale: (s) => setLayout(() => displayMatrix.setOverrideScale(s)),
  });

  const mediaGlossaryDict = mountMediaSurfaceChrome(rootContainer, app, {
    openInspector: () => { if (devTools.isOpen()) devTools.close(); if (layoutInspectorEl) layoutInspectorEl.open = true; syncUtilityState(); },
    expandPersona: () => { if (!personaEl) return; personaEl.expanded = true; personaEl.scrollIntoView?.({ block: 'center' }); personaEl.focus?.(); },
  });

  const appShell = mountOpenClientShell<ViewRendererContext>({
    viewHostEl: viewHost,
    mainEl,
    shellEl,
    navEl,
    navItems,
    routes: APP_ROUTE_METADATA,
    viewRegistry: {
      getCached: (view) => { const fn = getCachedViewRenderer(view); return fn ? wrapView(view, fn) : null; },
      load: async (view) => wrapView(view, await loadViewRenderer(view)),
    },
    ensureComponentsForView: ensureComposerComponentsForView,
    areComponentsLoadedForView: areComposerComponentsLoadedForView,
    onLeaveView: (previousView) => {
      if (previousView === 'player' && playerContext.el) teardownPlayerContext(playerContext, app);
      teardownHostVideos(viewHost);
      viewHost.innerHTML = '';
    },
    onUtilityState: () => ({
      ...getUtility(),
      profileName: profileName(selectStoreState(app.store)),
    }),
  });

  let lastSectionPath = '/', lastRenderedState: ComposerState | null = null, lastRoutePath = '', lastRecordedRoute = '';
  const renderView = (fromTick = false): void => {
    const route = app.router.getCurrent(), state = selectStoreState(app.store);
    const rawView = route.matched?.view || 'home';
    const view: AppViewId = isAppViewId(rawView) ? rawView : 'error';

    if (fromTick && route.path === lastRoutePath && view === 'player' && playerContext.el && viewHost.contains(playerContext.el) && isPlayheadOnlyTick(lastRenderedState, state)) {
      lastRenderedState = state; if (devTools.isOpen()) devTools.sync(); return;
    }

    lastRenderedState = state; lastRoutePath = route.path;
    if (docEl) { docEl.dir = state.settings?.textDirection || 'ltr'; docEl.lang = state.settings?.appLanguage || 'en-US'; }

    const navCtx = navEl ? resolveComposerNavActivePath(route, app, lastSectionPath) : null;
    if (navEl && navCtx) {
      syncShellDisplayLayout(shellEl, navEl, displayMatrix.getCurrent());
      lastSectionPath = navCtx.nextSectionPath;
      navEl.activePath = navCtx.activePath;

      const label = profileName(state);
      navEl.profile = { label, initials: label.slice(0, 2).toUpperCase(), path: '/profiles' };
      syncUtilityState();
    }

    if (notifsEl) notifsEl.notifications = state.notifications;
    notificationAutoDismiss.sync(state.notifications);
    syncAudioMiniPlayerBar(audioBar, app.audioQueue);
    if (tourSlot && mainEl && tourSlot.parentNode === viewHost) mainEl.insertBefore?.(tourSlot, viewHost);

    const prevView = appShell.getActiveView();
    const routeRender = appShell.renderRoute({
      view,
      route: route.path,
      ctx: { app, view, route, state, viewHost, ...(view === 'player' ? { playerContext } : {}) },
    });
    void routeRender.then(() => {
      if (navEl && navCtx) navEl.activePath = navCtx.activePath;
      if (view === 'player' ? prevView !== 'player' && (app.deviceContext.supportsTouch || app.deviceContext.targetId === 'mobile-web') : lastRecordedRoute.startsWith('/player/')) {
        void lockPlaybackOrientation(view === 'player' ? 'landscape' : 'unlock');
      }
      repositionHomeTourSlot(view, viewHost, tourSlot);
      if (mediaGlossaryDict && prevView !== view) bindGlossaryTooltips(viewHost, mediaGlossaryDict, { autoAnnotate: true });
    });

    if (route.path !== lastRecordedRoute) {
      lastRecordedRoute = route.path; opsSignals.recordRouteView(route.path);
      const mem = getMem(); opsSignals.recordMemorySnapshot({ mountedComponents: mem.mountedCount, reclaimedRegions: mem.reclaimedCount });
      const rs = doc?.querySelector?.('#rs');
      if (rs) rs.textContent = route.path;
    }
    if (diagEl) diagEl.textContent = JSON.stringify({ app: APP_ID, targetId: app.deviceContext.targetId, backendId: app.backend.id, route: route.path, view });
    devTools.sync();
  };

  const shellBinder = createStandardShellEventBinder({
    rootContainer,
    router: app.router,
    windowTarget: windowRef && typeof (windowRef as EventTarget).dispatchEvent === 'function' ? windowRef as EventTarget : null,
    onPageHide: () => teardownPlayerContext(playerContext, app),
    renderView: rerender,
  });

  const listeners: ReadonlyArray<readonly [Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null, string, EventListener]> = [
    [windowRef, 'keydown', createShellKeyHandler({ app, navEl, devTools, spatialNav, layoutInspectorEl, onSearchShortcut: () => queueMicrotask(() => viewHost.querySelector?.<SbcSearchView>(SBC_TAGS.SEARCH_VIEW)?.focusInput?.()) })],
    [windowRef, 'pageshow', () => { app.router.resolveCurrent(); }],
    [rootContainer, SBC_EVENTS.NAV_UTILITY, (ev) => handleNavUtilityAction(readOptString(Reflect.get(ev, 'detail'), 'action'), { docEl, layoutInspectorEl, devTools, tourEl, renderView })],
    [rootContainer, SBC_EVENTS.LAYOUT_INSPECTOR_CHANGE, () => { syncShellDisplayLayout(shellEl, navEl, displayMatrix.refresh()); tourEl?.completeStep?.('inspector'); syncUtilityState(); devTools.sync(); }],
    [rootContainer, 'sbc-layout-inspector-toggle', syncUtilityState],
    [rootContainer, 'jellyfin-connect-complete', () => { void onConnectJellyfin?.(); }],
    [rootContainer, 'jellyfin-connect-disconnect', () => { void onDisconnectJellyfin?.(); }],
  ];
  const bindListeners = (add: boolean): void => { for (const [el, ev, fn] of listeners) el?.[add ? 'addEventListener' : 'removeEventListener']?.(ev, fn); };
  bindListeners(true);

  const unbindTouchGestures = bindMobileTouchGestures(
    shellEl,
    viewHost,
    (open) => { if (navEl && /drawer|bar/.test(navEl.layout)) navEl[open ? 'openMenu' : 'closeMenu'](); },
    (delta) => { if (playerContext.el) rootContainer.dispatchEvent?.(new CustomEvent(SBC_EVENTS.PLAYER_ACTION, { detail: { command: delta < 0 ? 'seek-back' : 'seek-forward' } })); },
    () => viewHost.getBoundingClientRect?.().width || 390,
  );
  const unbindEvents = bindViewEvents(app, rootContainer, rerender);
  const unsubRouter = app.router.subscribe(rerender), unsubStore = app.store.subscribe(() => renderView(true));
  rerender();

  return () => {
    notificationAutoDismiss.destroy();
    bindListeners(false);
    shellBinder.unbind();
    appShell.unmount();
    teardownPlayerContext(playerContext, app);
    teardownHostVideos(viewHost);

    opsSignals.destroy();
    displayMatrix.cleanup();
    devTools.teardown();

    unbindModality?.(); unbindTouchGestures(); unbindEvents(); unsubRouter(); unsubStore();
  };
};

import {
  createStandardShellEventBinder,
  mountOpenClientShell,
} from '@openwebclient/app-kit/app';
import { APP_VIEW_ID, isAppViewId, type AppViewId } from '@openwebclient/app-kit/routing';
import { createAppOpsSignalsClient } from '@openwebclient/app-kit/shell/ops';
import { getDefaultViewportReclaimer } from '@openwebclient/core';
import { bindInputModalityDom, createSpatialDomNavigator } from '@openwebclient/platform';
import { bindGlossaryTooltips, createNotificationAutoDismiss } from '@openwebclient/ui-chrome';
import { renderAppShellMarkup } from '@openwebclient/ui-chrome/shell';
import { getComponentMemoryStats } from '@openwebclient/ui-kit';
import * as tok from '@openwebclient/ui-tokens';
import { SBC_EVENTS } from '@openwebclient/ui-tokens/events';
import type { ViewRendererContext } from '../../components/index.ts';
import { buildNavItems } from '../navItems.ts';
import { COMPOSER_ROUTES } from '../composerRoutes.ts';
import { selectActiveProfile, selectPlaybackState, selectStoreState } from '#selectors';
import type { ComposerApp, ComposerState, MountMediaViewsOptions, PlayerMountContext } from '#types';
import { bindViewEvents } from '../controllers/bindViewEvents.ts';
import { bindMobileTouchGestures, lockPlaybackOrientation } from '../controllers/mobileTouchGestures.ts';
import { bindContainerDisplayMatrix } from '../theme/displayMatrix.ts';
import { pushNotification } from '../controllers/eventBinder.ts';
import { buildAccountMenuContract } from './accountMenuProjection.ts';
import { registerComponentGroup } from '../lazyComponentGroups.ts';
import { mountDevToolsAndAutomation } from './mountDevToolsAndAutomation.ts';
import { ensureMediaShellStyles, mountMediaSurfaceChrome, queryComposerShellRefs, syncAudioMiniPlayerBar } from './mountShellHelpers.ts';
import { teardownHostVideos, teardownPlayerContext } from './renderActiveView.ts';
import {
  applyComposerDisplayTheme, buildComposerLayoutControl, COMPOSER_LAYOUT_MODES, handleNavUtilityAction,
  isPlayheadOnlyTick, readThemeMode, repositionHomeTourSlot, syncShellDisplayLayout, syncThemeFavicon,
} from './shellChromeHelpers.ts';

export type { MountMediaViewsOptions } from '#types';

const APP_ID = 'best-media-software-system-ever';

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

  const strictFlag = app.featureFlags.getAll()['displayMatrix.strictBinding'];
  const displayMatrix = bindContainerDisplayMatrix(shellEl, app.deviceContext, (l) => syncShellDisplayLayout(shellEl, navEl, l), {
    ...(typeof strictFlag === 'boolean' ? { strictBinding: strictFlag } : {}),
    windowRef,
  });

  layoutInspectorEl?.attachController?.(displayMatrix.rawController, shellEl);
  applyComposerDisplayTheme(docEl, readThemeMode(docEl));
  const navItems = buildNavItems(app.backend.capabilities, app.i18n);

  const playerContext: PlayerMountContext = { el: null, loadedStreamUrl: null };
  const spatialNav = createSpatialDomNavigator({ rootContainer, eventBus: app.eventBus });
  const unbindModality = typeof doc?.addEventListener === 'function' ? bindInputModalityDom({ targetDocument: doc, inputManager: app.inputManager, eventBus: app.eventBus }) : null;
  const notificationAutoDismiss = createNotificationAutoDismiss({ ms: app.notificationAutoDismissMs, dismiss: (id) => { app.store.dispatch('NOTIFICATION/DISMISS', id); } });
  const rerender = (): void => renderView(false);
  const setLayout = (fn: () => void): void => { fn(); rerender(); };

  const getMem = () => ({ ...getComponentMemoryStats(), ...getDefaultViewportReclaimer().getStats() });
  const { opsSignals } = createAppOpsSignalsClient({ app: APP_ID, targetId: app.deviceContext.targetId });
  const getUtility = () => ({ themeMode: readThemeMode(docEl), inspectorOpen: Boolean(layoutInspectorEl?.open), devToolsOpen: devTools.isOpen() });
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
    routes: COMPOSER_ROUTES,
    opsSignals,
    getMountedCount: () => getMem().mountedCount,
    getReclaimedCount: () => getMem().reclaimedCount,
    onLeaveView: (previousView) => {
      if (previousView === APP_VIEW_ID.PLAYER && playerContext.el) teardownPlayerContext(playerContext, app);
      teardownHostVideos(viewHost);
      viewHost.innerHTML = '';
    },
    onUtilityState: () => ({
      ...getUtility(),
      profileName: String(selectActiveProfile(selectStoreState(app.store))?.['name'] || 'Guest'),
      profileMode: 'menu',
    }),
  });

  let lastRenderedState: ComposerState | null = null, lastRoutePath = '';
  const renderView = (fromTick = false): void => {
    const route = app.router.getCurrent(), state = selectStoreState(app.store);
    const rawView = route.matched?.view || 'home';
    const view: AppViewId = isAppViewId(rawView) ? rawView : 'error';

    if (fromTick && route.path === lastRoutePath && view === APP_VIEW_ID.PLAYER && playerContext.el && viewHost.contains(playerContext.el) && isPlayheadOnlyTick(lastRenderedState, state)) {
      lastRenderedState = state; if (devTools.isOpen()) devTools.sync(); return;
    }

    lastRenderedState = state;
    if (docEl) { docEl.dir = state.settings?.textDirection || 'ltr'; docEl.lang = state.settings?.appLanguage || 'en-US'; }

    if (notifsEl) notifsEl.notifications = state.notifications;
    notificationAutoDismiss.sync(state.notifications);
    syncAudioMiniPlayerBar(audioBar, app.audioQueue);
    if (tourSlot && mainEl && tourSlot.parentNode === viewHost) mainEl.insertBefore?.(tourSlot, viewHost);

    const prevView = appShell.getActiveView();
    const routeRender = appShell.renderRoute({
      view,
      route: route.path,
      isLivePlayback: selectPlaybackState(app.playback).isLive,
      ctx: { app, view, route, state, viewHost, ...(view === APP_VIEW_ID.PLAYER ? { playerContext } : {}) },
    });
    void routeRender.then(() => {
      if (view === APP_VIEW_ID.PLAYER ? prevView !== APP_VIEW_ID.PLAYER && (app.deviceContext.supportsTouch || app.deviceContext.targetId === 'mobile-web') : prevView === APP_VIEW_ID.PLAYER) {
        void lockPlaybackOrientation(view === APP_VIEW_ID.PLAYER ? 'landscape' : 'unlock');
      }
      repositionHomeTourSlot(view, viewHost, tourSlot);
      if (mediaGlossaryDict && prevView !== view) bindGlossaryTooltips(viewHost, mediaGlossaryDict, { autoAnnotate: true });
    });

    if (route.path !== lastRoutePath) {
      lastRoutePath = route.path;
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
    keyHandlerDeps: {
      getInputManager: () => app.inputManager, spatialNav, router: app.router, devTools,
      getLayoutInspectorEl: () => layoutInspectorEl, getNavEl: () => navEl,
      getSearchViewEl: () => viewHost.querySelector?.('sbc-search-view') ?? null,
    },
    onPageHide: () => teardownPlayerContext(playerContext, app),
    renderView: rerender,
  });

  const onPageShow = () => { app.router.resolveCurrent(); };
  windowRef?.addEventListener?.('pageshow', onPageShow);
  shellBinder.binder.on<{ action?: string }>(SBC_EVENTS.NAV_UTILITY, (d) => handleNavUtilityAction(d?.action, { docEl, layoutInspectorEl, devTools, tourEl, renderView }));
  shellBinder.binder.on(SBC_EVENTS.LAYOUT_INSPECTOR_CHANGE, () => { syncShellDisplayLayout(shellEl, navEl, displayMatrix.refresh()); tourEl?.completeStep?.('inspector'); syncUtilityState(); devTools.sync(); });
  shellBinder.binder.on('sbc-layout-inspector-toggle', syncUtilityState);

  const openStepFlow = (defaultServerUrl?: string): void => {
    void import('./jellyfinStepFlow.ts').then((m) =>
      m.openJellyfinStepFlowModal({
        rootContainer,
        ...(defaultServerUrl !== undefined ? { defaultServerUrl } : {}),
        onAuthenticated: () => { void onConnectJellyfin?.(); },
      }),
    );
  };

  shellBinder.binder.on('sbc-profile-menu-toggle', () => {
    void registerComponentGroup('account').then(() => {
      if (!doc) return;
      const menu = rootContainer.querySelector('sbc-account-menu') ?? doc.createElement('sbc-account-menu');
      if (!menu.parentNode) rootContainer.appendChild(menu);
      menu.contract = buildAccountMenuContract(selectStoreState(app.store));
      menu.open = !menu.open;
    });
  });

  shellBinder.binder.on<{ kind?: string; targetPath?: string; profileId?: string }>('sbc-account-action', (d) => {
    if (d?.kind === 'navigate' && d.targetPath) app.router.navigate(d.targetPath);
    else if (d?.kind === 'switch-profile' && d.profileId) void app.selectProfile(d.profileId);
    else if (d?.kind === 'sign-in' || d?.kind === 'manage-connection') openStepFlow();
    else if (d?.kind === 'sign-out') { void onDisconnectJellyfin?.(); }
  });

  shellBinder.binder.on<{ serverUrl?: string }>('open-jellyfin-step-flow', (d) => openStepFlow(d?.serverUrl));
  shellBinder.binder.on('jellyfin-connect-complete', () => { void onConnectJellyfin?.(); });
  shellBinder.binder.on('jellyfin-connect-disconnect', () => { void onDisconnectJellyfin?.(); });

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
    windowRef?.removeEventListener?.('pageshow', onPageShow);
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

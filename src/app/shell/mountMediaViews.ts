import { getDefaultViewportReclaimer } from '@openwebclient/core';
import { bindInputModalityDom, createSpatialDomNavigator } from '@openwebclient/platform';
import type { SbcSearchView } from '@openwebclient/ui-catalog';
import { bindGlossaryTooltips } from '@openwebclient/ui-chrome';
import { getComponentMemoryStats } from '@openwebclient/ui-kit';
import * as tok from '@openwebclient/ui-tokens';
import { buildNavItems } from '#app/routes';
import { selectActiveProfile, selectStoreState } from '#selectors';
import type { ComposerApp, ComposerState } from '#types';
import { readOptString } from '#utils';
import { bindViewEvents } from '../controllers/bindViewEvents.ts';
import { bindMobileTouchGestures, lockPlaybackOrientation } from '../controllers/mobileTouchGestures.ts';
import { bindContainerDisplayMatrix } from '../theme/displayMatrix.ts';
import { createShellKeyHandler, pushNotification } from '../controllers/eventBinder.ts';
import { createNotificationAutoDismiss } from './notificationAutoDismiss.ts';
import { mountDevToolsAndAutomation } from './mountDevToolsAndAutomation.ts';
import { createComposerOpsSignals, queryComposerShellRefs, syncAudioMiniPlayerBar } from './mountShellHelpers.ts';
import { renderActiveView, teardownHostVideos, teardownPlayerContext } from './renderActiveView.ts';
import { mountMediaSurfaceChrome, renderMediaShellHtml } from './renderMediaShellHtml.ts';
import {
  applyComposerDisplayTheme, buildComposerLayoutControl, COMPOSER_LAYOUT_MODES, handleNavUtilityAction,
  isPlayheadOnlyTick, readThemeMode, repositionHomeTourSlot, resolveComposerNavActivePath, syncShellDisplayLayout,
} from './shellChromeHelpers.ts';
import type { MountMediaViewsOptions, PlayerMountContext } from '#types';

export type { MountMediaViewsOptions } from '#types';

const APP_ID = 'best-media-software-system-ever';

/** Mounts the zero-framework OpenClient Media shell, Display Matrix, shared Lab/Inspector chrome, and route render loop. */
export const mountMediaViews = (
  app: ComposerApp,
  rootContainer: HTMLElement | null | undefined,
  { onSwitchBackend = null, onSwitchTarget = null, onConnectJellyfin = null, onDisconnectJellyfin = null, windowRef = typeof window !== 'undefined' ? window : null }: MountMediaViewsOptions = {},
): () => void => {
  if (!rootContainer) throw new TypeError('Missing root DOM container');
  const doc = rootContainer.ownerDocument;
  const pres = tok.applyDeviceTargetPresentation(app.deviceContext, doc?.documentElement ?? null);
  rootContainer.innerHTML = renderMediaShellHtml(pres.safeAreaInsetPx);

  const refs = queryComposerShellRefs(rootContainer);
  const { docEl, shellEl, navEl, mainEl, viewHost, layoutInspectorEl, tourSlot, tourEl } = refs;
  shellEl.style?.setProperty?.('--sbc-safe-area-inset', `${pres.safeAreaInsetPx}px`);

  const strictFlag = app.featureFlags.getAll()['displayMatrix.strictBinding'];
  const displayMatrix = bindContainerDisplayMatrix(shellEl, app.deviceContext, (l) => syncShellDisplayLayout(shellEl, navEl, l), {
    ...(typeof strictFlag === 'boolean' ? { strictBinding: strictFlag } : {}),
    windowRef,
  });

  layoutInspectorEl?.attachController?.(displayMatrix.rawController, shellEl);
  applyComposerDisplayTheme(docEl, readThemeMode(docEl));
  if (navEl) navEl.items = buildNavItems(app.backend.capabilities, app.i18n);

  const playerContext: PlayerMountContext = { el: null, loadedStreamUrl: null };
  const spatialNav = createSpatialDomNavigator({ rootContainer, eventBus: app.eventBus });
  const unbindModality = typeof doc?.addEventListener === 'function'
    ? bindInputModalityDom({ targetDocument: doc, inputManager: app.inputManager, eventBus: app.eventBus })
    : null;
  const notificationAutoDismiss = createNotificationAutoDismiss({ ms: app.notificationAutoDismissMs, dismiss: (id) => { app.store.dispatch('NOTIFICATION/DISMISS', id); } });
  const getMem = () => ({ ...getComponentMemoryStats(), ...getDefaultViewportReclaimer().getStats() });
  const opsSignals = createComposerOpsSignals(APP_ID, app, rootContainer);

  const syncUtilityState = (): void => { if (navEl) navEl.utilityState = { enabled: true, themeMode: readThemeMode(docEl), inspectorOpen: Boolean(layoutInspectorEl?.open), devToolsOpen: devTools.isOpen() }; };
  const setLayout = (fn: () => void): void => { fn(); renderView(); };

  const devTools = mountDevToolsAndAutomation(app, rootContainer, {
    overlayEl: refs.overlayEl, displayMatrix, shellEl,
    getCapabilitySummary: () => `${pres.summary} · ${app.backend.label ?? app.backend.id}`,
    getLayoutControl: () => buildComposerLayoutControl(displayMatrix),
    getTelemetrySnapshot: () => ({ uiMode: pres.uiMode, theme: tok.getActiveTheme().id, memory: getMem(), opsSignals: opsSignals.getSnapshot() }),
    onSelectTheme: (id) => { pushNotification(app, `Theme: ${tok.applyTheme(id, undefined, docEl).label}`); },
    onSelectTarget: onSwitchTarget, onSelectBackend: onSwitchBackend,
    onToggleOpen: (open, ov) => { spatialNav.setFocusTrap(open ? ov.shadowRoot : null); syncUtilityState(); },
    onFlagToggle: (key, val) => { if (key === 'displayMatrix.strictBinding') displayMatrix.setStrictBinding(Boolean(val)); },
    onToggleLayoutStrict: (enabled) => setLayout(() => displayMatrix.setStrictBinding(enabled)),
    onSelectLayoutMode: (m) => setLayout(() => {
      const hit = COMPOSER_LAYOUT_MODES.find((x) => x.id === m);
      if (hit?.id === 'auto') displayMatrix.setStrictBinding(true);
      else if (hit) displayMatrix.setOverrideMode(hit.id);
    }),
    onSelectLayoutScale: (s) => setLayout(() => displayMatrix.setOverrideScale(s)),
  });

  const mediaGlossaryDict = mountMediaSurfaceChrome(rootContainer, app, {
    openInspector: () => { if (devTools.isOpen()) devTools.close(); if (layoutInspectorEl) layoutInspectorEl.open = true; syncUtilityState(); },
    expandPersona: () => { const p = refs.personaEl; if (!p) return; p.expanded = true; p.scrollIntoView?.({ behavior: 'smooth', block: 'center' }); p.focus?.(); },
  });

  let lastSectionPath = '/', lastRenderedState: ComposerState | null = null, lastRoutePath = '', lastRecordedRoute = '';
  const renderView = (fromStoreTick = false): void => {
    const route = app.router.getCurrent(), state = selectStoreState(app.store), view = route.matched?.view || 'home';
    if (fromStoreTick && route.path === lastRoutePath && view === 'player' && playerContext.el && viewHost.contains(playerContext.el) && isPlayheadOnlyTick(lastRenderedState, state)) {
      lastRenderedState = state; if (devTools.isOpen()) devTools.sync(); return;
    }

    lastRenderedState = state; lastRoutePath = route.path;
    if (docEl) { docEl.dir = state.settings?.textDirection || 'ltr'; docEl.lang = state.settings?.appLanguage || 'en-US'; }

    if (navEl) {
      syncShellDisplayLayout(shellEl, navEl, displayMatrix.getCurrent());
      const navCtx = resolveComposerNavActivePath(route, app, lastSectionPath);
      lastSectionPath = navCtx.nextSectionPath;

      navEl.activePath = navCtx.activePath;
      const label = String(selectActiveProfile(state)?.['name'] || 'Guest');
      navEl.profile = { label, initials: label.slice(0, 2).toUpperCase(), path: '/profiles' };
      syncUtilityState();
    }

    mainEl?.setAttribute?.('data-active-view', view);
    if (refs.notifsEl) refs.notifsEl.notifications = state.notifications;
    notificationAutoDismiss.sync(state.notifications);
    syncAudioMiniPlayerBar(refs.audioBar, app.audioQueue);
    if (tourSlot && mainEl && tourSlot.parentNode === viewHost) mainEl.insertBefore?.(tourSlot, viewHost);

    const mountedNewDom = renderActiveView({ app, view, route, state, viewHost, playerContext });
    if (view === 'player' ? mountedNewDom && (app.deviceContext.supportsTouch || app.deviceContext.targetId === 'mobile-web') : lastRecordedRoute.startsWith('/player/')) {
      void lockPlaybackOrientation(view === 'player' ? 'landscape' : 'unlock');
    }
    repositionHomeTourSlot(view, viewHost, tourSlot);
    if (mediaGlossaryDict && mountedNewDom) bindGlossaryTooltips(viewHost, mediaGlossaryDict, { autoAnnotate: true, hoverOpenDelayMs: 220, hoverCloseDelayMs: 140 });

    if (route.path !== lastRecordedRoute) {
      lastRecordedRoute = route.path; opsSignals.recordRouteView(route.path);
      const mem = getMem(); opsSignals.recordMemorySnapshot({ mountedComponents: mem.mountedCount, reclaimedRegions: mem.reclaimedCount });
    }
    if (refs.diagEl) refs.diagEl.textContent = JSON.stringify({ app: APP_ID, targetId: app.deviceContext.targetId, backendId: app.backend.id, route: route.path, view }, null, 2);
    devTools.sync();
  };

  const listeners: ReadonlyArray<readonly [Pick<EventTarget, 'addEventListener' | 'removeEventListener'> | null, string, EventListener]> = [
    [windowRef, 'keydown', createShellKeyHandler({ app, navEl, devTools, spatialNav, layoutInspectorEl, onSearchShortcut: () => queueMicrotask(() => viewHost.querySelector?.<SbcSearchView>('sbc-search-view')?.focusInput?.()) })],
    [windowRef, 'pagehide', () => teardownPlayerContext(playerContext, app)],
    [windowRef, 'pageshow', () => { app.router.resolveCurrent(); }],
    [rootContainer, 'sbc-nav-utility', (ev) => handleNavUtilityAction(readOptString(Reflect.get(ev, 'detail'), 'action'), { docEl, layoutInspectorEl, devTools, tourEl, renderView })],
    [rootContainer, 'sbc-layout-inspector-change', () => { syncShellDisplayLayout(shellEl, navEl, displayMatrix.refresh()); tourEl?.completeStep?.('inspector'); syncUtilityState(); devTools.sync(); }],
    [rootContainer, 'sbc-layout-inspector-toggle', syncUtilityState],
    [rootContainer, 'jellyfin-connect-complete', () => { void onConnectJellyfin?.(); }],
    [rootContainer, 'jellyfin-connect-disconnect', () => { void onDisconnectJellyfin?.(); }],
  ];
  for (const [el, ev, fn] of listeners) el?.addEventListener?.(ev, fn);

  const unbindTouchGestures = bindMobileTouchGestures(
    shellEl,
    viewHost,
    (open) => { if (navEl && /drawer|bar/.test(navEl.layout)) navEl[open ? 'openMenu' : 'closeMenu'](); },
    (delta) => { if (playerContext.el) rootContainer.dispatchEvent?.(new CustomEvent('sbc-player-action', { detail: { command: delta < 0 ? 'seek-back' : 'seek-forward' } })); },
    () => viewHost.getBoundingClientRect?.().width || 390,
  );
  const unbindEvents = bindViewEvents(app, rootContainer, () => renderView(false));
  const unsubRouter = app.router.subscribe(() => renderView(false)), unsubStore = app.store.subscribe(() => renderView(true));
  renderView(false);

  return () => {
    notificationAutoDismiss.destroy();
    for (const [el, ev, fn] of listeners) el?.removeEventListener?.(ev, fn);

    teardownPlayerContext(playerContext, app);
    teardownHostVideos(viewHost);
    opsSignals.destroy();
    displayMatrix.cleanup();
    devTools.teardown();

    for (const cleanup of [unbindModality, unbindTouchGestures, unbindEvents, unsubRouter, unsubStore]) cleanup?.();
  };
};

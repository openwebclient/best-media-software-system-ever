import {
  createSpatialDomNavigator,
  type KeyEventLike,
  type SbcAudioMiniPlayer,
  type SbcNotificationCenter,
  type SbcSideNav,
} from 'shared-browser-client-components';
import { buildNavItems } from '../routes.ts';
import type { ComposerApp } from '../types.ts';
import { bindViewEvents } from './bindViewEvents.ts';
import { mountDevToolsAndAutomation } from './mountDevToolsAndAutomation.ts';
import { renderActiveView, type PlayerMountContext } from './renderActiveView.ts';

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

  const navEl = rootContainer.querySelector('#bmsse-nav') as SbcSideNav | null;
  const notifsEl = rootContainer.querySelector('#bmsse-notifs') as SbcNotificationCenter | null;
  const viewHost = rootContainer.querySelector('#bmsse-view') as HTMLElement;
  const audioBar = rootContainer.querySelector('#bmsse-audio-bar') as SbcAudioMiniPlayer | null;
  const diagEl = rootContainer.querySelector('#diagnostics');
  const backendSel = rootContainer.querySelector('#bmsse-backend-select') as HTMLSelectElement | null;

  const onBackendChange = (): void => {
    if (backendSel) onSwitchBackend?.(backendSel.value);
  };
  if (backendSel && onSwitchBackend) {
    backendSel.addEventListener('change', onBackendChange);
  }

  if (navEl) navEl.items = buildNavItems(app.backend.capabilities, app.i18n);
  const playerContext: PlayerMountContext = { el: null, loadedStreamUrl: null };
  const spatialNav = createSpatialDomNavigator({
    rootContainer,
    eventBus: app.eventBus,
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

    if (navEl) navEl.activePath = route.path;
    if (notifsEl) notifsEl.notifications = state.notifications;
    if (audioBar) audioBar.queueState = app.audioQueue.getState();

    renderActiveView({ app, view, route, state, viewHost, playerContext });
    devTools.sync();

    if (diagEl) {
      diagEl.textContent = JSON.stringify({
        app: 'best-media-software-system-ever', targetId: app.deviceContext.targetId,
        clientClass: app.deviceContext.clientClass, backendId: app.backend.id,
        route: route.path, view, basePath: app.router.basePath,
        publicPath: app.router.publicPath, packaged: app.router.packaged,
        inputMode: app.inputManager.getMode(),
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

  windowRef?.addEventListener?.('keydown', handleKeyDown);
  const devTools = mountDevToolsAndAutomation(app, rootContainer);
  const unbindEvents = bindViewEvents(app, rootContainer, renderView);
  const unsubRouter = app.router.subscribe(renderView);
  const unsubStore = app.store.subscribe(renderView);
  renderView();

  return () => {
    windowRef?.removeEventListener?.('keydown', handleKeyDown);
    if (backendSel && onSwitchBackend) {
      backendSel.removeEventListener('change', onBackendChange);
    }
    devTools.teardown();
    unbindEvents();
    unsubRouter();
    unsubStore();
  };
}

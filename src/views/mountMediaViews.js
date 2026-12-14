import { createSpatialDomNavigator } from 'shared-browser-client-components';
import { buildNavItems } from '../routes.js';
import { bindViewEvents } from './bindViewEvents.js';
import { renderActiveView } from './renderActiveView.js';

export function mountMediaViews(
  app,
  rootContainer,
  { onSwitchBackend = null, windowRef = typeof window !== 'undefined' ? window : null } = {},
) {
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

  const navEl = rootContainer.querySelector('#bmsse-nav');
  const notifsEl = rootContainer.querySelector('#bmsse-notifs');
  const viewHost = rootContainer.querySelector('#bmsse-view');
  const audioBar = rootContainer.querySelector('#bmsse-audio-bar');
  const diagEl = rootContainer.querySelector('#diagnostics');
  const backendSel = rootContainer.querySelector('#bmsse-backend-select');

  const onBackendChange = () => onSwitchBackend?.(backendSel.value);
  if (backendSel && onSwitchBackend) {
    backendSel.addEventListener('change', onBackendChange);
  }

  navEl.items = buildNavItems(app.backend.capabilities, app.i18n);
  const playerContext = { el: null, loadedStreamUrl: null };
  const spatialNav = createSpatialDomNavigator({
    rootContainer,
    eventBus: app.eventBus,
  });

  function renderView() {
    const route = app.router.getCurrent();
    const state = app.store.getState();
    const view = route.matched?.view || 'home';
    const docEl = rootContainer.ownerDocument?.documentElement;
    if (docEl) {
      docEl.dir = state.settings?.textDirection || 'ltr';
      docEl.lang = state.settings?.appLanguage || 'en-US';
    }

    navEl.activePath = route.path;
    notifsEl.notifications = state.notifications;
    audioBar.queueState = app.audioQueue.getState();

    renderActiveView({ app, view, route, state, viewHost, playerContext });

    diagEl.textContent = JSON.stringify(
      {
        app: 'best-media-software-system-ever',
        targetId: app.deviceContext.targetId,
        clientClass: app.deviceContext.clientClass,
        backendId: app.backend.id,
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

  function handleKeyDown(event) {
    const result = app.inputManager.handleKeyEvent(event);
    const action = result?.action;
    if (!action) return;
    if (action === 'up' || action === 'down' || action === 'left' || action === 'right') {
      spatialNav.move(action);
    } else if (action === 'back' && app.router.getCurrent().path !== '/') {
      app.router.navigate('/');
    }
  }

  windowRef?.addEventListener?.('keydown', handleKeyDown);
  const unbindEvents = bindViewEvents(app, rootContainer, renderView);
  const unsubRouter = app.router.subscribe(renderView);
  const unsubStore = app.store.subscribe(renderView);
  renderView();

  return () => {
    windowRef?.removeEventListener?.('keydown', handleKeyDown);
    if (backendSel && onSwitchBackend) {
      backendSel.removeEventListener('change', onBackendChange);
    }
    unbindEvents();
    unsubRouter();
    unsubStore();
  };
}

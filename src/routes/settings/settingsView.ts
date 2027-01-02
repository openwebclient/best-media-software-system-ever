import { createServerProfileStore } from '@openwebclient/app-kit/servers';
import { renderSharedSettingsView } from '@openwebclient/app-kit/views';
import { STORAGE_KEYS } from '@openwebclient/primitives/storage-keys';
import { SBC_TAGS } from '@openwebclient/ui-tokens/tags';
import { CONNECTION_STEP, isConnectionStep, jellyfinConnectionStore, resolveJellyfinConnectionStep } from '../../shared/state/index.ts';
import { selectPlaybackState } from '#selectors';
import { BACKEND_FLAVOR, type BackendFlavor } from '#types';
import { mountEl, type ViewRendererContext } from '../../components/index.ts';

const autoOpenedReauthHosts = new WeakSet<HTMLElement>();

/** Renders `/settings` via `renderSharedSettingsView` with `slot="servers"` and Jellyfin step-flow modal wiring. */
export const renderSettingsView = ({ app, route, state, viewHost }: ViewRendererContext): void => {
  const s = jellyfinConnectionStore.getRedactedSummary();
  const rawStep = resolveJellyfinConnectionStep(s);
  const step = isConnectionStep(rawStep) ? rawStep : CONNECTION_STEP.DISCONNECTED;
  const dispatchStepFlow = (): void => {
    viewHost.dispatchEvent?.(new CustomEvent('open-jellyfin-step-flow', { bubbles: true }));
  };

  const result = renderSharedSettingsView({
    host: viewHost,
    settings: state.settings,
    deviceInfo: {
      targetId: app.deviceContext.targetId,
      clientClass: app.deviceContext.clientClass,
      backendId: app.backend.id,
      capabilities: app.backend.capabilities,
      basePath: app.router.basePath,
    },
    backendSummary: {
      diLayer: 'composer',
      providerLabel: app.backend.label ?? app.backend.id,
      ...(s.serverUrl ? { endpoint: s.serverUrl } : {}),
      sessionStatus: s.connected ? `${step}${s.serverName ? `: ${s.serverName}` : ''}` : step,
    },
    subtitleStyle: selectPlaybackState(app.playback).subtitleStyle,
    onOpenConnectionFlow: dispatchStepFlow,
    renderServerSwitcher: (slotHost) => {
      slotHost.innerHTML = '';
      const btn = mountEl(slotHost, 'button', {
        className: 'jf-p jf-a',
        textContent: s.connected ? `${step}: ${s.serverName} · Manage` : `${step} · Connect Jellyfin Server`,
      });
      btn.setAttribute?.('data-action', 'open-jellyfin-connect');
      btn.setAttribute?.('data-connection-step', step);
      btn.addEventListener?.('click', dispatchStepFlow);

      if (s.connected) {
        const disc = mountEl(slotHost, 'button', { className: 'jf-p', textContent: 'Disconnect' });
        disc.setAttribute?.('data-action', 'disconnect-jellyfin');
        disc.addEventListener?.('click', () => {
          jellyfinConnectionStore.disconnect();
          viewHost.dispatchEvent?.(new CustomEvent('jellyfin-connect-disconnect', { bubbles: true }));
        });
      }

      const saved = app.serverRegistry.listServers();
      const fl = (f?: string): BackendFlavor => (f === BACKEND_FLAVOR.OTT ? BACKEND_FLAVOR.OTT : BACKEND_FLAVOR.JELLYFIN);
      const list = saved.length > 0 ? saved : [{ id: app.backend.id, name: app.backend.label || 'Primary Jellyfin', url: 'http://localhost:8096', flavor: app.backend.flavor }];
      const store = createServerProfileStore({ storageKey: STORAGE_KEYS.SERVERS, defaultServers: list.map((x) => ({ id: x.id, name: x.name, targetUrl: x.url, flavor: fl(x.flavor), mode: 'direct' as const })) });
      mountEl(slotHost, SBC_TAGS.SERVER_SWITCHER, {
        servers: store.list().map((p) => ({ id: p.id, name: p.name ?? p.id, url: p.targetUrl, flavor: fl(p.flavor) })),
        activeServerId: app.serverRegistry.getActiveServer()?.id || store.getActive()?.id || app.backend.id,
      });
    },
  });

  const tab = route?.query?.['tab'];
  if (typeof tab === 'string' && tab && result.settingsRouterEl) result.settingsRouterEl.activeTab = tab;

  if (route?.query?.['reauth'] === '1' && !autoOpenedReauthHosts.has(viewHost)) {
    autoOpenedReauthHosts.add(viewHost);
    dispatchStepFlow();
  } else if (route?.query?.['reauth'] !== '1') {
    autoOpenedReauthHosts.delete(viewHost);
  }
};

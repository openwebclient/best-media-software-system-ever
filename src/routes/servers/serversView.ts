import { createServerProfileStore } from '@openwebclient/app-kit/servers';
import { STORAGE_KEYS } from '@openwebclient/primitives/storage-keys';
import { SBC_TAGS } from '@openwebclient/ui-tokens/tags';
import { BACKEND_FLAVOR, type BackendFlavor } from '#types';
import { mountEl, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/servers` multi-server connection switcher and Connect Jellyfin Server view. */
export const renderServersView = ({ app, viewHost }: ViewRendererContext): void => {
  const btn = mountEl(viewHost, 'button', { className: 'jf-p jf-a', textContent: 'Connect Jellyfin Server' });
  btn.setAttribute?.('data-action', 'open-jellyfin-connect');
  btn.addEventListener?.('click', () => {
    viewHost.dispatchEvent?.(new CustomEvent('open-jellyfin-step-flow', { bubbles: true }));
  });

  const saved = app.serverRegistry.listServers();
  const fl = (f?: string): BackendFlavor => (f === BACKEND_FLAVOR.OTT ? BACKEND_FLAVOR.OTT : BACKEND_FLAVOR.JELLYFIN);
  const list = saved.length > 0 ? saved : [{ id: app.backend.id, name: app.backend.label || 'Primary Jellyfin', url: 'http://localhost:8096', flavor: app.backend.flavor }];
  const store = createServerProfileStore({ storageKey: STORAGE_KEYS.SERVERS, defaultServers: list.map((s) => ({ id: s.id, name: s.name, targetUrl: s.url, flavor: fl(s.flavor), mode: 'direct' as const })) });

  mountEl(viewHost, SBC_TAGS.SERVER_SWITCHER, {
    servers: store.list().map((p) => ({ id: p.id, name: p.name ?? p.id, url: p.targetUrl, flavor: fl(p.flavor) })),
    activeServerId: app.serverRegistry.getActiveServer()?.id || store.getActive()?.id || app.backend.id,
  });
};

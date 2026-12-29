import { createServerProfileStore } from '@openwebclient/app-kit/servers';
import { mountEl, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/servers` multi-server connection switcher and Connect Jellyfin Server view. */
export const renderServersView = ({ app, viewHost }: ViewRendererContext): void => {
  void import('../../components/openclientJellyfinConnect.ts').then((m) => m.registerJellyfinConnectElement());
  viewHost.appendChild(document.createElement('openclient-jellyfin-connect'));

  const saved = app.serverRegistry.listServers();
  const fl = (f?: string): 'ott' | 'jellyfin' => (f === 'ott' ? 'ott' : 'jellyfin');
  const list = saved.length > 0 ? saved : [{ id: app.backend.id, name: app.backend.label || 'Primary Jellyfin', url: 'http://localhost:8096', flavor: app.backend.flavor }];
  const store = createServerProfileStore({ storageKey: 'bmsse:servers', defaultServers: list.map((s) => ({ id: s.id, name: s.name, targetUrl: s.url, flavor: fl(s.flavor), mode: 'direct' as const })) });

  mountEl(viewHost, 'sbc-server-switcher', {
    servers: store.list().map((p) => ({ id: p.id, name: p.name ?? p.id, url: p.targetUrl, flavor: fl(p.flavor) })),
    activeServerId: app.serverRegistry.getActiveServer()?.id || store.getActive()?.id || app.backend.id,
  });
};

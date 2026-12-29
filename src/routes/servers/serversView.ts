import { pickStrings } from '#utils';
import { mountEl, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/servers` multi-server connection switcher and Connect Jellyfin Server view. */
export const renderServersView = ({ app, viewHost }: ViewRendererContext): void => {
  void import('../../components/openclientJellyfinConnect.ts').then((m) => m.registerJellyfinConnectElement());
  viewHost.appendChild(document.createElement('openclient-jellyfin-connect'));

  const saved = app.serverRegistry.listServers();
  const fl = (f?: string): 'ott' | 'jellyfin' => (f === 'ott' ? 'ott' : 'jellyfin');
  mountEl(viewHost, 'sbc-server-switcher', {
    servers: saved.length > 0
      ? saved.map((s) => ({ id: s.id, name: s.name, url: s.url, flavor: fl(s.flavor), ...pickStrings({ ...s }, ['version']) }))
      : [{ id: app.backend.id, name: app.backend.label || 'Primary Jellyfin', url: 'http://localhost:8096', flavor: fl(app.backend.flavor) }],
    activeServerId: app.serverRegistry.getActiveServer()?.id || app.backend.id,
  });
};

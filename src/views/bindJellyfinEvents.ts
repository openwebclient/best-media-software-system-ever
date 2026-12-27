import { selectCatalogFromStore } from '#selectors';
import type { ComposerApp } from '#types';
import { createBinderActions, type EventBinder } from './eventBinder.ts';

export function bindJellyfinEvents(app: ComposerApp, rootContainer: EventTarget, on: EventBinder['on'], renderView: () => void): void {
  const { tr, nav, notify } = createBinderActions(app);

  on<{ action?: string }>('sbc-music-action', (d) => {
    tr('music:action', d);
    if (d.action === 'instant-mix') notify('Started Instant Mix radio.');
  }, true);

  on<Record<string, unknown>>('sbc-reader-progress', (d) => tr('reader:progress', d));
  on('sbc-reader-close', () => nav('/libraries'), true);
  on<Record<string, unknown>>('sbc-photo-action', (d) => tr('photos:action', d));

  on<{ action?: string; id?: string; value?: string }>('sbc-admin-console-action', async (d) => {
    tr('admin:console_action', d);
    const ext = app.backend.adminExtended, a = d.action;
    if (a === 'refresh-library') await app.triggerLibraryScan();
    else if (ext && a === 'run-task' && d.id) await ext.runScheduledTask(d.id);
    else if (ext && a === 'create-api-key' && d.value) await ext.createApiKey(d.value);
    else if (ext && a === 'revoke-api-key' && d.id) await ext.revokeApiKey(d.id);
    else notify(`Admin: ${a || 'update'}`);
  }, true);

  on<Record<string, unknown>>('sbc-wizard-complete', async (d) => {
    tr('wizard:complete', d);
    if (app.backend.wizard) {
      if (d['locale']) await app.backend.wizard.updateStartupConfiguration({ UICulture: d['locale'] });
      await app.backend.wizard.completeStartupWizard();
    }
    notify('Setup completed.');
    nav('/');
  }, true);

  on<{ action?: string; serverId?: string; name?: string; url?: string }>('sbc-server-action', async (d) => {
    tr('servers:action', d);
    if (d.action === 'add' && d.url) {
      const ping = await app.serverRegistry.pingServer(d.url);
      app.serverRegistry.upsertServer({
        id: d.serverId || `srv-${Date.now()}`,
        name: ping.serverName || d.name || 'Server',
        url: d.url,
        flavor: 'jellyfin',
        ...(ping.version !== undefined ? { version: ping.version } : {}),
      });
    } else if (d.action === 'connect' && d.serverId) app.serverRegistry.setActiveServer(d.serverId);
    else if (d.action === 'remove' && d.serverId) app.serverRegistry.removeServer(d.serverId);
    notify(`Server: ${d.action || 'connect'}`);
  }, true);

  on<{ item?: Record<string, unknown>; seasonId?: string }>('sbc-select-season', async (d) => {
    const itemId = String(d.item?.['id'] ?? '');
    if (!itemId || !d.seasonId) return;
    const episodes = (await app.backend.catalog.getEpisodes?.(itemId, d.seasonId)) ?? [];
    app.store.dispatch('STATE/PATCH', { catalog: { ...selectCatalogFromStore(app.store), selectedItem: { ...(d.item || {}), activeSeasonId: d.seasonId, episodes } } });
    renderView();
  });

  on<{ mode?: string; username?: string; password?: string; secret?: string }>('sbc-server-auth', async (d) => {
    if (d.mode === 'password' && d.username) {
      await app.submitAuth({ mode: 'password', email: d.username, password: d.password || '' });
      notify(`Signed in as ${d.username}.`);
    } else if (d.mode === 'quick-connect-start' && app.backend.auth.initiateQuickConnect) {
      const qc = await app.backend.auth.initiateQuickConnect();
      const qFn: unknown = Reflect.get(rootContainer, 'querySelector');
      const sw: unknown = typeof qFn === 'function' ? Reflect.apply(qFn, rootContainer, ['sbc-server-switcher']) : null;
      if (sw && typeof sw === 'object') {
        Reflect.set(sw, 'quickConnectState', { code: qc.code, secret: qc.secret });
        Reflect.set(sw, 'statusMessage', `QuickConnect ${qc.code}`);
      }
      notify(`QuickConnect: ${qc.code}`);
    } else if (d.mode === 'quick-connect-poll' && d.secret && app.backend.auth.pollQuickConnect) {
      const res = await app.backend.auth.pollQuickConnect(d.secret);
      notify(res.authenticated ? 'Approved.' : 'Waiting...');
    }
  }, true);

  on<{ action?: string; id?: string; title?: string; overview?: string; collectionName?: string }>('sbc-metadata-action', async (d) => {
    tr('metadata:action', d);
    const meta = app.backend.metadata, a = d.action;
    if (meta && a === 'save' && d.id) await meta.updateItem(d.id, { Name: d.title, Overview: d.overview });
    else if (meta && a === 'identify' && d.id) await meta.identifyItem(d.id, { Name: d.title });
    else if (meta && a === 'create-collection' && d.collectionName) await meta.createCollection(d.collectionName, d.id ? [d.id] : []);
    notify(`Metadata ${a || 'saved'}.`);
  }, true);
}

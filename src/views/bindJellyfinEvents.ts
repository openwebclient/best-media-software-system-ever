import { selectCatalogState } from '../selectors/index.ts';
import type { ComposerApp } from '../types.ts';
import { createEventBinder, pushNotification } from './eventBinder.ts';

export function bindJellyfinEvents(
  app: ComposerApp,
  rootContainer: EventTarget,
  renderView: () => void,
): () => void {
  const { on, unbind } = createEventBinder(rootContainer, renderView);

  on<{ action?: string; trackId?: string; startSec?: number }>('sbc-music-action', (d) => {
    app.telemetry?.track('music:action', { action: d.action, trackId: d.trackId });
    if (d.action === 'instant-mix') pushNotification(app, 'Started Instant Mix radio.');
  }, true);

  on<{ page?: number; pct?: number }>('sbc-reader-progress', (d) => {
    app.telemetry?.track('reader:progress', { page: d.page, pct: d.pct });
  });

  on('sbc-reader-close', () => { app.router.navigate('/libraries'); }, true);

  on<{ action?: string; active?: boolean }>('sbc-photo-action', (d) => {
    app.telemetry?.track('photos:action', { action: d.action, active: d.active });
  });

  on<{ action?: string; id?: string; value?: string }>('sbc-admin-console-action', async (d) => {
    app.telemetry?.track('admin:console_action', { action: d.action, id: d.id });
    const ext = app.backend.adminExtended;

    if (d.action === 'refresh-library') await app.triggerLibraryScan();
    else if (d.action === 'run-task' && d.id && ext) await ext.runScheduledTask(d.id);
    else if (d.action === 'create-api-key' && d.value && ext) await ext.createApiKey(d.value);
    else if (d.action === 'revoke-api-key' && d.id && ext) await ext.revokeApiKey(d.id);
    else pushNotification(app, `Admin action queued: ${d.action || 'update'}`);
  }, true);

  on<Record<string, unknown>>('sbc-wizard-complete', async (d) => {
    app.telemetry?.track('wizard:complete', { locale: d['locale'] });
    if (app.backend.wizard) {
      if (d['locale']) await app.backend.wizard.updateStartupConfiguration({ UICulture: d['locale'] });
      await app.backend.wizard.completeStartupWizard();
    }

    pushNotification(app, 'Server setup completed.');
    app.router.navigate('/');
  }, true);

  on<{ action?: string; serverId?: string; name?: string; url?: string }>('sbc-server-action', async (d) => {
    app.telemetry?.track('servers:action', { action: d.action, serverId: d.serverId, url: d.url });

    if (d.action === 'add' && d.url) {
      const ping = await app.serverRegistry.pingServer(d.url);
      app.serverRegistry.upsertServer({
        id: d.serverId || `srv-${Date.now()}`,
        name: ping.serverName || d.name || 'Media Server',
        url: d.url,
        flavor: 'jellyfin',
        version: ping.version,
      });
    } else if (d.action === 'connect' && d.serverId) app.serverRegistry.setActiveServer(d.serverId);
    else if (d.action === 'remove' && d.serverId) app.serverRegistry.removeServer(d.serverId);

    pushNotification(app, `Server action: ${d.action || 'connect'}`);
  }, true);

  on<{ item?: Record<string, unknown>; seasonId?: string }>('sbc-select-season', async (d) => {
    const itemId = String(d.item?.['id'] ?? '');
    if (!itemId || !d.seasonId) return;

    const episodes = (await app.backend.catalog.getEpisodes?.(itemId, d.seasonId)) ?? [];
    app.store.dispatch('STATE/PATCH', {
      catalog: {
        ...selectCatalogState(app.store.getState()),
        selectedItem: { ...(d.item || {}), activeSeasonId: d.seasonId, episodes },
      },
    });
    renderView();
  });

  on<{ mode?: string; serverUrl?: string; username?: string; password?: string; secret?: string }>('sbc-server-auth', async (d) => {
    if (d.mode === 'password' && d.username) {
      await app.submitAuth({ mode: 'password', email: d.username, password: d.password || '' });
      pushNotification(app, `Signed in as ${d.username}.`);
    } else if (d.mode === 'quick-connect-start' && app.backend.auth.initiateQuickConnect) {
      const qc = await app.backend.auth.initiateQuickConnect();
      const switcher = (rootContainer as HTMLElement).querySelector?.('sbc-server-switcher') as
        | { quickConnectState?: unknown; statusMessage?: string }
        | null;
      if (switcher) {
        switcher.quickConnectState = { code: qc.code, secret: qc.secret };
        switcher.statusMessage = `QuickConnect code ${qc.code} ready — approve in Jellyfin Dashboard.`;
      }
      pushNotification(app, `QuickConnect code: ${qc.code}`);
    } else if (d.mode === 'quick-connect-poll' && d.secret && app.backend.auth.pollQuickConnect) {
      const res = await app.backend.auth.pollQuickConnect(d.secret);
      pushNotification(
        app,
        res.authenticated ? 'QuickConnect approved! Session active.' : 'Waiting for QuickConnect approval...',
      );
    }
  }, true);

  on<{ action?: string; id?: string; title?: string; overview?: string; collectionName?: string }>('sbc-metadata-action', async (d) => {
    app.telemetry?.track('metadata:action', { action: d.action, id: d.id });
    const meta = app.backend.metadata;

    if (d.action === 'save' && d.id && meta) await meta.updateItem(d.id, { Name: d.title, Overview: d.overview });
    else if (d.action === 'identify' && d.id && meta) await meta.identifyItem(d.id, { Name: d.title });
    else if (d.action === 'create-collection' && d.collectionName && meta) {
      await meta.createCollection(d.collectionName, d.id ? [d.id] : []);
    }

    pushNotification(app, `Metadata ${d.action || 'saved'}.`);
  }, true);

  return unbind;
}

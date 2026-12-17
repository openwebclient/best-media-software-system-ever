import { selectCatalogState } from '../selectors/index.ts';
import type { ComposerApp } from '../types.ts';

export function bindJellyfinEvents(
  app: ComposerApp,
  rootContainer: EventTarget,
  renderView: () => void,
): () => void {
  const listeners: Array<[string, EventListener]> = [];
  const on = <T>(eventName: string, handler: (detail: T) => void | Promise<void>) => {
    const wrapped: EventListener = (ev) => {
      void handler((ev as CustomEvent<T>).detail);
    };
    rootContainer.addEventListener(eventName, wrapped);
    listeners.push([eventName, wrapped]);
  };

  on<{ action?: string; trackId?: string; startSec?: number }>('sbc-music-action', (d) => {
    app.telemetry?.track('music:action', { action: d.action, trackId: d.trackId });
    if (d.action === 'instant-mix') {
      app.store.dispatch('NOTIFICATION/PUSH', { message: 'Started Instant Mix radio.' });
    }
    renderView();
  });

  on<{ page?: number; pct?: number }>('sbc-reader-progress', (d) => {
    app.telemetry?.track('reader:progress', { page: d.page, pct: d.pct });
  });

  on('sbc-reader-close', () => {
    app.router.navigate('/libraries');
    renderView();
  });

  on<{ action?: string; active?: boolean }>('sbc-photo-action', (d) => {
    app.telemetry?.track('photos:action', { action: d.action, active: d.active });
  });

  on<{ action?: string; id?: string; value?: string }>('sbc-admin-console-action', async (d) => {
    app.telemetry?.track('admin:console_action', { action: d.action, id: d.id });
    if (d.action === 'refresh-library') await app.triggerLibraryScan();
    else if (d.action === 'run-task' && d.id && app.backend.adminExtended) {
      await app.backend.adminExtended.runScheduledTask(d.id);
    } else if (d.action === 'create-api-key' && d.value && app.backend.adminExtended) {
      await app.backend.adminExtended.createApiKey(d.value);
    } else if (d.action === 'revoke-api-key' && d.id && app.backend.adminExtended) {
      await app.backend.adminExtended.revokeApiKey(d.id);
    } else {
      app.store.dispatch('NOTIFICATION/PUSH', { message: `Admin action queued: ${d.action || 'update'}` });
    }
    renderView();
  });

  on<Record<string, unknown>>('sbc-wizard-complete', async (d) => {
    app.telemetry?.track('wizard:complete', { locale: d['locale'] });
    if (app.backend.wizard) {
      if (d['locale']) await app.backend.wizard.updateStartupConfiguration({ UICulture: d['locale'] });
      await app.backend.wizard.completeStartupWizard();
    }
    app.store.dispatch('NOTIFICATION/PUSH', { message: 'Server setup completed.' });
    app.router.navigate('/');
    renderView();
  });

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
    } else if (d.action === 'connect' && d.serverId) {
      app.serverRegistry.setActiveServer(d.serverId);
    } else if (d.action === 'remove' && d.serverId) {
      app.serverRegistry.removeServer(d.serverId);
    }

    app.store.dispatch('NOTIFICATION/PUSH', { message: `Server action: ${d.action || 'connect'}` });
    renderView();
  });

  on<{ item?: Record<string, unknown>; seasonId?: string }>('sbc-select-season', async (d) => {
    const itemId = String(d.item?.['id'] ?? '');
    if (!itemId || !d.seasonId) return;

    const episodes = (await app.backend.catalog.getEpisodes?.(itemId, d.seasonId)) ?? [];
    const curCatalog = selectCatalogState(app.store.getState());
    app.store.dispatch('STATE/PATCH', {
      catalog: {
        ...curCatalog,
        selectedItem: { ...(d.item || {}), activeSeasonId: d.seasonId, episodes },
      },
    });
    renderView();
  });

  on<{ mode?: string; serverUrl?: string; username?: string; password?: string; secret?: string }>(
    'sbc-server-auth',
    async (d) => {
      if (d.mode === 'password' && d.username) {
        await app.submitAuth({ mode: 'password', email: d.username, password: d.password || '' });
        app.store.dispatch('NOTIFICATION/PUSH', { message: `Signed in as ${d.username}.` });
      } else if (d.mode === 'quick-connect-start' && app.backend.auth.initiateQuickConnect) {
        const qc = await app.backend.auth.initiateQuickConnect();
        const switcher = (rootContainer as HTMLElement).querySelector?.('sbc-server-switcher') as
          | { quickConnectState?: unknown; statusMessage?: string }
          | null;
        if (switcher) {
          switcher.quickConnectState = { code: qc.code, secret: qc.secret };
          switcher.statusMessage = `QuickConnect code ${qc.code} ready — approve in Jellyfin Dashboard.`;
        }
        app.store.dispatch('NOTIFICATION/PUSH', { message: `QuickConnect code: ${qc.code}` });
      } else if (d.mode === 'quick-connect-poll' && d.secret && app.backend.auth.pollQuickConnect) {
        const res = await app.backend.auth.pollQuickConnect(d.secret);
        app.store.dispatch('NOTIFICATION/PUSH', {
          message: res.authenticated ? 'QuickConnect approved! Session active.' : 'Waiting for QuickConnect approval...',
        });
      }
      renderView();
    },
  );

  on<{ action?: string; id?: string; title?: string; overview?: string; collectionName?: string }>(
    'sbc-metadata-action',
    async (d) => {
      app.telemetry?.track('metadata:action', { action: d.action, id: d.id });
      if (d.action === 'save' && d.id && app.backend.metadata) {
        await app.backend.metadata.updateItem(d.id, { Name: d.title, Overview: d.overview });
      } else if (d.action === 'identify' && d.id && app.backend.metadata) {
        await app.backend.metadata.identifyItem(d.id, { Name: d.title });
      } else if (d.action === 'create-collection' && d.collectionName && app.backend.metadata) {
        await app.backend.metadata.createCollection(d.collectionName, d.id ? [d.id] : []);
      }
      app.store.dispatch('NOTIFICATION/PUSH', { message: `Metadata ${d.action || 'saved'}.` });
      renderView();
    },
  );

  return function unbindJellyfinEvents(): void {
    for (const [eventName, handler] of listeners) {
      rootContainer.removeEventListener(eventName, handler);
    }
  };
}

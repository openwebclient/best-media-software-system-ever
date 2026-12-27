import { selectCatalogFromStore } from '#selectors';
import type { ComposerApp } from '#types';
import { isRecord, readOptString } from '#utils';
import { runFeedbackAction, type FeedbackButtonSpec } from '../../components/actionFeedback.ts';
import { createBinderActions, type EventBinder } from './eventBinder.ts';

export function bindJellyfinEvents(app: ComposerApp, rootContainer: EventTarget, on: EventBinder['on'], renderView: () => void): void {
  const { tr, nav, notify } = createBinderActions(app);
  const pending = new Set<string>();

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

    if (a === 'refresh-library') {
      await runFeedbackAction({
        pending,
        key: 'admin:refresh-library',
        rootContainer,
        target: { tag: 'sbc-server-admin-console', selector: 'button[data-op="refresh-library"]' },
        busyLabel: 'Scanning…',
        action: async () => { await app.triggerLibraryScan(); },
        onError: (message) => {
          tr('admin:library_scan_failed', { error: message });
          notify(`Library scan failed: ${message}`);
        },
        renderView,
        focus: 'control',
      });
      return;
    }

    if (ext && a === 'run-task' && d.id) await ext.runScheduledTask(d.id);
    else if (ext && a === 'create-api-key' && d.value) await ext.createApiKey(d.value);
    else if (ext && a === 'revoke-api-key' && d.id) await ext.revokeApiKey(d.id);
    else notify(`Admin: ${a || 'update'}`);

    renderView();
  }, false);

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

  on<{ action?: string; id?: string; title?: string; overview?: string; collectionName?: string; item?: unknown }>('sbc-metadata-action', async (d) => {
    tr('metadata:action', d);
    const action = d.action || 'save';
    const itemId = readOptString(d.item, 'id') ?? d.id;
    const title = readOptString(d.item, 'title') ?? d.title;
    const overview = readOptString(d.item, 'overview') ?? d.overview;
    const collectionName = readOptString(d.item, 'collectionName') ?? d.collectionName;

    const target: FeedbackButtonSpec = action === 'identify'
      ? { tag: 'sbc-metadata-editor', selector: 'button[data-action="identify"]' }
      : action === 'refresh-images'
        ? { tag: 'sbc-metadata-editor', selector: 'button[data-action="refresh-images"]' }
        : { tag: 'sbc-metadata-editor', selector: 'button[type="submit"]' };
    const busyLabel = action === 'save' ? 'Saving…' : action === 'identify' ? 'Identifying…' : action === 'refresh-images' ? 'Refreshing images…' : 'Working…';

    await runFeedbackAction({
      pending,
      key: `metadata:${action}:${itemId ?? ''}`,
      rootContainer,
      target,
      busyLabel,
      action: async () => {
        const meta = app.backend.metadata;
        const fail = (reason: string, message: string): void => {
          tr('metadata:action_failed', { action, reason });
          notify(message);
        };

        if (action === 'refresh-images') {
          if (!itemId) { fail('missing-id', 'Image refresh failed: missing item ID.'); return; }
          const refreshFn: unknown = meta ? Reflect.get(meta, 'refreshImages') : null;

          if (!meta || typeof refreshFn !== 'function') {
            fail('unsupported', 'Refresh images is not supported by this server.');
            return;
          }
          const result: unknown = await Reflect.apply(refreshFn, meta, [itemId]);
          if (isRecord(result) && result['refreshed'] === false) throw new Error('server rejected image refresh');

          notify('Images refreshed.');
          return;
        }

        if (!meta) {
          fail('unsupported', `Metadata ${action} failed: server does not support metadata updates.`);
          return;
        }
        if (action === 'create-collection') {
          if (!collectionName) { fail('missing-collection', 'Collection failed: missing collection name.'); return; }
          await meta.createCollection(collectionName, itemId ? [itemId] : []);

          notify('Collection created.');
          return;
        }
        if (!itemId) {
          fail('missing-id', `Metadata ${action} failed: missing item ID.`);
          return;
        }

        if (action === 'save') {
          const result = await meta.updateItem(itemId, { Name: title, Overview: overview });
          if (isRecord(result) && result['updated'] === false) throw new Error('server rejected metadata update');

          notify('Metadata saved.');
        } else if (action === 'identify') {
          const matches = await meta.identifyItem(itemId, { Name: title });
          const count = Array.isArray(matches) ? matches.length : 0;

          notify(count > 0 ? `Metadata identified (${count} match${count === 1 ? '' : 'es'}).` : 'No metadata match found.');
        } else {
          fail('unknown-action', `Metadata action rejected: ${action}.`);
        }
      },
      onError: (message) => {
        tr('metadata:action_failed', { action, error: message });
        notify(`Metadata ${action} failed: ${message}`);
      },
      renderView,
      focus: 'control',
    });
  }, false);
}

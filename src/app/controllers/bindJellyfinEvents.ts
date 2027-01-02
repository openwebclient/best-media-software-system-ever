import { selectCatalogFromStore } from '#selectors';
import { BACKEND_FLAVOR, STORE_ACTIONS, type ComposerApp } from '#types';
import { isRecord, readOptString } from '#utils';
import { createFeedbackRunner, type FeedbackButtonSpec } from '../../components/actionFeedback.ts';
import { createBinderActions, runLibraryScanFeedback, type EventBinder } from './eventBinder.ts';
import { CONTROLLER_DOM_SELECTOR, CONTROLLER_DOM_TAG } from './domSelectorRegistry.ts';
import { SBC_EVENT } from './sbcEventRegistry.ts';

export const bindJellyfinEvents = (app: ComposerApp, rootContainer: EventTarget, on: EventBinder['on'], renderView: () => void): void => {
  const { tr, nav, notify } = createBinderActions(app);
  const runFb = createFeedbackRunner(new Set(), rootContainer, renderView);

  on<{ action?: string }>(SBC_EVENT.MUSIC_ACTION, (d) => { tr('music:action', d); if (d.action === 'instant-mix') notify('Started Instant Mix radio.'); }, true);
  on(SBC_EVENT.READER_PROGRESS, (d) => tr('reader:progress', d));
  on(SBC_EVENT.READER_CLOSE, () => nav('/libraries'), true);
  on(SBC_EVENT.PHOTO_ACTION, (d) => tr('photos:action', d));

  on<{ action?: string; id?: string; value?: string }>(SBC_EVENT.ADMIN_CONSOLE_ACTION, async (d) => {
    tr('admin:console_action', d);
    const ext = app.backend.adminExtended, a = d.action;
    if (a === 'refresh-library') return runLibraryScanFeedback(app, runFb, tr, notify, CONTROLLER_DOM_TAG.SERVER_ADMIN_CONSOLE, CONTROLLER_DOM_SELECTOR.BUTTON_OP_REFRESH_LIBRARY);
    if (ext && a === 'run-task' && d.id) await ext.runScheduledTask(d.id);
    else if (ext && a === 'create-api-key' && d.value) await ext.createApiKey(d.value);
    else if (ext && a === 'revoke-api-key' && d.id) await ext.revokeApiKey(d.id);
    else notify(`Admin: ${a || 'update'}`);
    renderView();
  }, false);

  on<Record<string, unknown>>(SBC_EVENT.WIZARD_COMPLETE, async (d) => {
    tr('wizard:complete', d);
    if (app.backend.wizard) {
      if (d['locale']) await app.backend.wizard.updateStartupConfiguration({ UICulture: d['locale'] });
      await app.backend.wizard.completeStartupWizard();
    }
    notify('Setup done.');
    nav('/');
  }, true);

  on<{ action?: string; serverId?: string; name?: string; url?: string }>(SBC_EVENT.SERVER_ACTION, async (d) => {
    tr('servers:action', d);
    if (d.action === 'add' && d.url) {
      const ping = await app.serverRegistry.pingServer(d.url);
      app.serverRegistry.upsertServer({ id: d.serverId || `srv-${Date.now()}`, name: ping.serverName || d.name || 'Server', url: d.url, flavor: BACKEND_FLAVOR.JELLYFIN, ...(ping.version !== undefined ? { version: ping.version } : {}) });
    } else if (d.action === 'connect' && d.serverId) app.serverRegistry.setActiveServer(d.serverId);
    else if (d.action === 'remove' && d.serverId) app.serverRegistry.removeServer(d.serverId);
    notify(`Server: ${d.action || 'connect'}`);
  }, true);

  on<{ item?: Record<string, unknown>; seasonId?: string }>(SBC_EVENT.SELECT_SEASON, async (d) => {
    const seriesId = (typeof d.item?.['seriesId'] === 'string' && d.item['seriesId']) || String(d.item?.['id'] ?? '');
    if (!seriesId || !d.seasonId) return;
    const episodes = (await app.backend.catalog.getEpisodes?.(seriesId, d.seasonId)) ?? [];
    app.store.dispatch(STORE_ACTIONS.STATE_PATCH, { catalog: { ...selectCatalogFromStore(app.store), selectedItem: { ...(d.item || {}), activeSeasonId: d.seasonId, episodes } } });
    renderView();
  });

  on<{ mode?: string; username?: string; password?: string; secret?: string }>(SBC_EVENT.SERVER_AUTH, async (d) => {
    if (d.mode === 'password' && d.username) {
      await app.submitAuth({ mode: 'password', email: d.username, password: d.password || '' });
      notify(`Signed in: ${d.username}`);
    } else if (d.mode === 'quick-connect-start' && app.backend.auth.initiateQuickConnect) {
      const qc = await app.backend.auth.initiateQuickConnect();
      const qFn: unknown = Reflect.get(rootContainer, 'querySelector');
      const sw: unknown = typeof qFn === 'function' ? Reflect.apply(qFn, rootContainer, [CONTROLLER_DOM_TAG.SERVER_SWITCHER]) : null;
      if (isRecord(sw)) { sw['quickConnectState'] = { code: qc.code, secret: qc.secret }; sw['statusMessage'] = `QuickConnect ${qc.code}`; }
      notify(`QC: ${qc.code}`);
    } else if (d.mode === 'quick-connect-poll' && d.secret && app.backend.auth.pollQuickConnect) {
      notify((await app.backend.auth.pollQuickConnect(d.secret)).authenticated ? 'Approved.' : 'Waiting...');
    }
  }, true);

  on<{ action?: string; id?: string; title?: string; overview?: string; collectionName?: string; item?: unknown }>(SBC_EVENT.METADATA_ACTION, async (d) => {
    tr('metadata:action', d);
    const action = d.action || 'save', pick = (k: string) => readOptString(d.item, k) ?? readOptString(d, k);
    const itemId = pick('id'), title = pick('title'), overview = pick('overview'), collectionName = pick('collectionName');
    const selector = action === 'identify'
      ? CONTROLLER_DOM_SELECTOR.BUTTON_ACTION_IDENTIFY
      : action === 'refresh-images'
        ? CONTROLLER_DOM_SELECTOR.BUTTON_ACTION_REFRESH_IMAGES
        : CONTROLLER_DOM_SELECTOR.BUTTON_SUBMIT;
    const target: FeedbackButtonSpec = { tag: CONTROLLER_DOM_TAG.METADATA_EDITOR, selector };
    const busy = ({ save: 'Saving…', identify: 'Identifying…', 'refresh-images': 'Refreshing…' })[action] ?? 'Working…';

    await runFb(`metadata:${action}:${itemId ?? ''}`, target, busy, async () => {
      const meta = app.backend.metadata;
      const fail = (reason: string, message: string): void => { tr('metadata:action_failed', { action, reason }); notify(message); };
      if (!meta) return fail('unsupported', 'Metadata failed: does not support metadata updates.');

      if (action === 'create-collection') {
        if (!collectionName) return fail('missing-collection', 'Missing name.');
        await meta.createCollection(collectionName, itemId ? [itemId] : []);
        return notify('Created.');
      }

      if (!itemId) return fail('missing-id', 'Missing ID.');

      if (action === 'refresh-images') {
        const fn: unknown = Reflect.get(meta, 'refreshImages');
        if (typeof fn !== 'function') return fail('unsupported', 'Refresh images is not supported by this server.');
        const res: unknown = await Reflect.apply(fn, meta, [itemId]);
        if (isRecord(res) && res['refreshed'] === false) throw new Error('rejected');
        return notify('Images refreshed.');
      }
      if (action === 'save') {
        const res = await meta.updateItem(itemId, { Name: title, Overview: overview });
        if (isRecord(res) && res['updated'] === false) throw new Error('rejected');
        notify('Metadata saved.');
      } else if (action === 'identify') {
        const matches = await meta.identifyItem(itemId, { Name: title }), count = Array.isArray(matches) ? matches.length : 0;
        notify(count > 0 ? `Metadata identified (${count} match${count === 1 ? '' : 'es'}).` : 'No metadata match found.');
      } else fail('unknown-action', `Rejected: ${action}.`);
    }, (error) => { tr('metadata:action_failed', { action, error }); notify(`Metadata ${action} failed: ${error}`); });
  }, false);
};

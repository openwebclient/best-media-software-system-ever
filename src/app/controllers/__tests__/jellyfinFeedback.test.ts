import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { selectStoreState } from '#selectors';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture } from '#test-fixtures';
import type { ComposerApp } from '#types';
import { bindJellyfinEvents } from '../bindJellyfinEvents.ts';
import { createEventBinder } from '../eventBinder.ts';
import {
  assertBusy, assertIdle, createDeferred, createFeedbackRoot, firstButton, flushMicrotasks,
} from '../../../__tests__/feedbackTestDom.ts';

type MetadataApi = NonNullable<ComposerApp['backend']['metadata']>;
interface RefreshMetadataApi extends MetadataApi {
  refreshImages?: (itemId: string) => Promise<unknown>;
}

async function bootApp(overrides: Partial<ComposerApp> = {}, tracked: string[] = []): Promise<ComposerApp> {
  const base = createMediaApp({
    targetConfig: createTargetConfigFixture(),
    backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
    telemetrySinks: [(ev) => tracked.push(ev.eventName)],
    runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
  });
  await base.boot();
  return { ...base, ...overrides };
}

describe('jellyfin action feedback', () => {
  it('handles metadata save payload item.id with pending feedback, guard, success toast, and focus retention', async () => {
    const tracked: string[] = [];
    const base = await bootApp({}, tracked);
    const gate = createDeferred();
    let updateCalls = 0;
    let updateId = '';
    let updatePatch: Record<string, unknown> = {};
    const metadata: MetadataApi = {
      updateItem: async (itemId, patch) => {
        updateCalls += 1;
        updateId = itemId;
        updatePatch = patch;
        await gate.promise;
        return { updated: true, itemId };
      },
      identifyItem: async () => [],
      createCollection: async () => ({}),
    };
    const app: ComposerApp = { ...base, backend: { ...base.backend, metadata } };
    const root = createFeedbackRoot({
      'sbc-metadata-editor': {
        buttons: [
          { label: 'Save Metadata', attrs: { type: 'submit' } },
          { label: 'Identify via TMDB/IMDb', attrs: { 'data-action': 'identify' } },
          { label: 'Refresh Images', attrs: { 'data-action': 'refresh-images' } },
        ],
      },
    });
    const saveBtn = root.buttons['sbc-metadata-editor']?.[0];
    const identifyBtn = root.buttons['sbc-metadata-editor']?.[1];
    assert.ok(saveBtn && identifyBtn);
    const binder = createEventBinder(root, () => {});
    let renders = 0;
    bindJellyfinEvents(app, root, binder.on, () => { renders += 1; });

    const detail = { action: 'save', item: { id: 'item-9', title: 'Updated', overview: 'New synopsis' } };
    await root.dispatch('sbc-metadata-action', detail);
    assertBusy(saveBtn, 'Saving');
    await root.dispatch('sbc-metadata-action', detail);
    assert.equal(updateCalls, 1);
    gate.resolve();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(updateCalls, 1);
    assert.equal(updateId, 'item-9');
    assert.deepEqual(updatePatch, { Name: 'Updated', Overview: 'New synopsis' });
    assert.ok(selectStoreState(app.store).notifications.some((n) => String(n['message']) === 'Metadata saved.'));
    assertIdle(saveBtn, 'Save Metadata');
    assert.ok(saveBtn.focusCalls >= 1);
    assert.ok(renders >= 1);
    assert.ok(tracked.includes('metadata:action'));
    binder.unbind();
  });

  it('handles metadata identify payload item.id and reports no-match truthfully', async () => {
    const tracked: string[] = [];
    const base = await bootApp({}, tracked);
    let identifyId = '';
    let identifyTitle = '';
    let identifyMatch = true;
    const metadata: MetadataApi = {
      updateItem: async (itemId) => ({ updated: true, itemId }),
      identifyItem: async (itemId, searchInfo) => {
        identifyId = itemId;
        identifyTitle = String(searchInfo['Name'] ?? '');
        return identifyMatch ? [{ id: 'match-1', name: 'Match' }] : [];
      },
      createCollection: async () => ({}),
    };
    const app: ComposerApp = { ...base, backend: { ...base.backend, metadata } };
    const root = createFeedbackRoot({
      'sbc-metadata-editor': { buttons: [{ label: 'Identify via TMDB/IMDb', attrs: { 'data-action': 'identify' } }] },
    });
    const identifyBtn = firstButton(root, 'sbc-metadata-editor');
    const binder = createEventBinder(root, () => {});
    bindJellyfinEvents(app, root, binder.on, () => {});

    await root.dispatch('sbc-metadata-action', { action: 'identify', item: { id: 'item-9', title: 'Match Me' } });
    await flushMicrotasks();
    assert.equal(identifyId, 'item-9');
    assert.equal(identifyTitle, 'Match Me');
    assert.ok(selectStoreState(app.store).notifications.some((n) => String(n['message']).includes('Metadata identified (1 match)')));
    assertIdle(identifyBtn, 'Identify via TMDB/IMDb');
    assert.ok(identifyBtn.focusCalls >= 1);

    identifyMatch = false;
    await root.dispatch('sbc-metadata-action', { action: 'identify', item: { id: 'item-9', title: 'No Match' } });
    await flushMicrotasks();
    assert.ok(selectStoreState(app.store).notifications.some((n) => String(n['message']).includes('No metadata match found')));
    binder.unbind();
  });

  it('explicitly rejects refresh-images when unsupported and never shows a no-op success toast', async () => {
    const tracked: string[] = [];
    const base = await bootApp({}, tracked);
    const metadata: MetadataApi = {
      updateItem: async (itemId) => ({ updated: true, itemId }),
      identifyItem: async () => [],
      createCollection: async () => ({}),
    };
    const app: ComposerApp = { ...base, backend: { ...base.backend, metadata } };
    const root = createFeedbackRoot({
      'sbc-metadata-editor': { buttons: [{ label: 'Refresh Images', attrs: { 'data-action': 'refresh-images' } }] },
    });
    const refreshBtn = firstButton(root, 'sbc-metadata-editor');
    const binder = createEventBinder(root, () => {});
    bindJellyfinEvents(app, root, binder.on, () => {});

    await root.dispatch('sbc-metadata-action', { action: 'refresh-images', id: 'item-9' });
    await flushMicrotasks();
    const notifications = selectStoreState(app.store).notifications.map((n) => String(n['message']));
    assert.ok(notifications.some((m) => m.includes('Refresh images is not supported by this server')));
    assert.equal(notifications.some((m) => m.includes('Images refreshed')), false);
    assertIdle(refreshBtn, 'Refresh Images');
    assert.ok(refreshBtn.focusCalls >= 1);
    assert.ok(tracked.includes('metadata:action_failed'));
    binder.unbind();
  });

  it('executes refresh-images when the backend exposes it and reports failure when metadata is unavailable', async () => {
    const tracked: string[] = [];
    const base = await bootApp({}, tracked);
    const refreshedIds: string[] = [];
    const metadata: RefreshMetadataApi = {
      updateItem: async (itemId) => ({ updated: true, itemId }),
      identifyItem: async () => [],
      createCollection: async () => ({}),
      refreshImages: async (itemId) => { refreshedIds.push(itemId); return { refreshed: true }; },
    };
    const app: ComposerApp = { ...base, backend: { ...base.backend, metadata } };
    const root = createFeedbackRoot({
      'sbc-metadata-editor': { buttons: [{ label: 'Refresh Images', attrs: { 'data-action': 'refresh-images' } }] },
    });
    const binder = createEventBinder(root, () => {});
    bindJellyfinEvents(app, root, binder.on, () => {});
    await root.dispatch('sbc-metadata-action', { action: 'refresh-images', id: 'item-9' });
    await flushMicrotasks();
    assert.deepEqual(refreshedIds, ['item-9']);
    assert.ok(selectStoreState(app.store).notifications.some((n) => String(n['message']) === 'Images refreshed.'));
    binder.unbind();

    const bareApp: ComposerApp = base;
    const bareRoot = createFeedbackRoot({
      'sbc-metadata-editor': { buttons: [{ label: 'Save Metadata', attrs: { type: 'submit' } }] },
    });
    const saveBtn = firstButton(bareRoot, 'sbc-metadata-editor');
    const bareBinder = createEventBinder(bareRoot, () => {});
    bindJellyfinEvents(bareApp, bareRoot, bareBinder.on, () => {});
    await bareRoot.dispatch('sbc-metadata-action', { action: 'save', item: { id: 'item-9', title: 'Updated' } });
    await flushMicrotasks();
    const bareNotifications = selectStoreState(bareApp.store).notifications.map((n) => String(n['message']));
    assert.ok(bareNotifications.some((m) => m.includes('does not support metadata updates')));
    assert.equal(bareNotifications.some((m) => m === 'Metadata saved.'), false);
    assertIdle(saveBtn, 'Save Metadata');
    assert.ok(saveBtn.focusCalls >= 1);

    await bareRoot.dispatch('sbc-metadata-action', { action: 'save', item: { title: 'Missing ID' } });
    await flushMicrotasks();
    assert.ok(selectStoreState(bareApp.store).notifications.some((n) => String(n['message']).includes('failed')));
    bareBinder.unbind();
  });

  it('reports metadata update failures without a success toast', async () => {
    const tracked: string[] = [];
    const base = await bootApp({}, tracked);
    const metadata: MetadataApi = {
      updateItem: async () => { throw new Error('Jellyfin 500'); },
      identifyItem: async () => [],
      createCollection: async () => ({}),
    };
    const app: ComposerApp = { ...base, backend: { ...base.backend, metadata } };
    const root = createFeedbackRoot({
      'sbc-metadata-editor': { buttons: [{ label: 'Save Metadata', attrs: { type: 'submit' } }] },
    });
    const saveBtn = firstButton(root, 'sbc-metadata-editor');
    const binder = createEventBinder(root, () => {});
    bindJellyfinEvents(app, root, binder.on, () => {});
    await root.dispatch('sbc-metadata-action', { action: 'save', item: { id: 'item-9', title: 'Updated' } });
    await flushMicrotasks();
    const notifications = selectStoreState(app.store).notifications.map((n) => String(n['message']));
    assert.ok(notifications.some((m) => m.includes('Metadata save failed: Jellyfin 500')));
    assert.equal(notifications.some((m) => m === 'Metadata saved.'), false);
    assertIdle(saveBtn, 'Save Metadata');
    assert.ok(saveBtn.focusCalls >= 1);
    assert.ok(tracked.includes('metadata:action_failed'));
    binder.unbind();
  });

  it('shows pending feedback for triggerLibraryScan with success/failure toasts and focus retention', async () => {
    const tracked: string[] = [];
    const base = await bootApp({}, tracked);
    const gate = createDeferred();
    let scanCalls = 0;
    const app: ComposerApp = {
      ...base,
      triggerLibraryScan: async () => {
        scanCalls += 1;
        await gate.promise;
        return base.triggerLibraryScan();
      },
    };
    const root = createFeedbackRoot({
      'sbc-server-admin-console': { buttons: [{ label: 'Scan All Libraries', attrs: { 'data-op': 'refresh-library' } }] },
    });
    const scanBtn = firstButton(root, 'sbc-server-admin-console');
    const binder = createEventBinder(root, () => {});
    let renders = 0;
    bindJellyfinEvents(app, root, binder.on, () => { renders += 1; });

    await root.dispatch('sbc-admin-console-action', { action: 'refresh-library' });
    assertBusy(scanBtn, 'Scanning');
    await root.dispatch('sbc-admin-console-action', { action: 'refresh-library' });
    assert.equal(scanCalls, 1);
    gate.resolve();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(scanCalls, 1);
    assert.ok(selectStoreState(app.store).notifications.some((n) => String(n['message']).includes('Library scan started')));
    assertIdle(scanBtn, 'Scan All Libraries');
    assert.ok(scanBtn.focusCalls >= 1);
    assert.ok(renders >= 1);
    assert.ok(tracked.includes('admin:console_action'));
    binder.unbind();

    const failRoot = createFeedbackRoot({
      'sbc-server-admin-console': { buttons: [{ label: 'Scan All Libraries', attrs: { 'data-op': 'refresh-library' } }] },
    });
    const failBtn = firstButton(failRoot, 'sbc-server-admin-console');
    const failApp: ComposerApp = { ...base, triggerLibraryScan: async () => { throw new Error('server offline'); } };
    const failBinder = createEventBinder(failRoot, () => {});
    bindJellyfinEvents(failApp, failRoot, failBinder.on, () => {});
    await failRoot.dispatch('sbc-admin-console-action', { action: 'refresh-library' });
    await flushMicrotasks();
    assert.ok(selectStoreState(failApp.store).notifications.some((n) => String(n['message']).includes('Library scan failed: server offline')));
    assertIdle(failBtn, 'Scan All Libraries');
    assert.ok(failBtn.focusCalls >= 1);
    assert.ok(tracked.includes('admin:library_scan_failed'));
    failBinder.unbind();
  });
});

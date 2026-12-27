import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { selectPlaybackState, selectStoreState } from '#selectors';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture } from '#test-fixtures';
import type { ComposerApp } from '#types';
import { bindEcosystemEvents } from '../bindEcosystemEvents.ts';
import { createEventBinder } from '../eventBinder.ts';
import {
  assertBusy, assertIdle, createDeferred, createFeedbackRoot, firstButton, flushMicrotasks,
} from '../../../__tests__/feedbackTestDom.ts';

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

describe('ecosystem action feedback', () => {
  it('handles live countdown Back with settled feedback and destination focus', async () => {
    const tracked: string[] = [];
    const app = await bootApp({}, tracked);
    const root = createFeedbackRoot({
      'sbc-live-countdown': { buttons: [{ label: 'Back to Guide', attrs: { 'data-action': 'back' } }] },
    });
    const binder = createEventBinder(root, () => {});
    bindEcosystemEvents(app, root, binder.on, () => {});

    await root.dispatch('sbc-live-countdown-action', { action: 'back', event: { id: 'prog-1', title: 'NHK Newsline & Japanology Live' } });
    assert.equal(app.router.getCurrent().path, '/live-tv');
    assert.ok(selectStoreState(app.store).notifications.some((n) => String(n['message']).includes('Returned to Live TV guide')));
    assert.ok(tracked.includes('livetv:countdown_back'));
    assert.ok(root.view.focusCalls >= 1);
    binder.unbind();
    for (const set of root.listeners.values()) assert.equal(set.size, 0);
  });

  it('tunes live countdown to the event channel with pending/disabled feedback, guard, and settled toast', async () => {
    const tracked: string[] = [];
    const base = await bootApp({}, tracked);
    const gate = createDeferred();
    let playCalls = 0;
    const app: ComposerApp = {
      ...base,
      playItem: async (itemId, opts) => {
        playCalls += 1;
        await gate.promise;
        return base.playItem(itemId, opts);
      },
    };
    const root = createFeedbackRoot({
      'sbc-live-countdown': { buttons: [{ label: 'Watch Live', attrs: { 'data-action': 'tune' } }] },
    });
    const button = firstButton(root, 'sbc-live-countdown');
    const binder = createEventBinder(root, () => {});
    bindEcosystemEvents(app, root, binder.on, () => {});

    const detail = { action: 'tune', event: { id: 'prog-1', title: 'NHK Newsline & Japanology Live' } };
    await root.dispatch('sbc-live-countdown-action', detail);
    assertBusy(button, 'Tuning live');
    await root.dispatch('sbc-live-countdown-action', detail);
    assert.equal(playCalls, 1);

    gate.resolve();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(playCalls, 1);
    assert.equal(app.router.getCurrent().path, '/player/ch-101');
    const playback = selectPlaybackState(app.playback);
    assert.equal(playback.item?.id, 'ch-101');
    assert.equal(playback.isLive, true);
    assert.ok(selectStoreState(app.store).notifications.some((n) => String(n['message']).includes('Tuning live: NHK Newsline & Japanology Live')));
    assert.ok(tracked.includes('livetv:tune'));
    assertIdle(button, 'Watch Live');
    assert.ok(root.view.focusCalls >= 1);
    binder.unbind();
  });

  it('restores store purchases with pending feedback, count/empty/error toasts, guard, and focus retention', async () => {
    const tracked: string[] = [];
    const base = await bootApp({}, tracked);
    const gate = createDeferred();
    let restoreCalls = 0;
    const app: ComposerApp = {
      ...base,
      billing: {
        ...base.billing,
        restorePurchases: async () => {
          restoreCalls += 1;
          await gate.promise;
          return [
            { sku: 'premium', transactionId: 'tx-1' },
            { sku: 'standard', transactionId: 'tx-2' },
          ];
        },
      },
    };
    const root = createFeedbackRoot({
      'sbc-paywall-plans': { buttons: [{ label: 'Restore Store Purchases', attrs: { 'data-action': 'restore' } }] },
    });
    const restoreBtn = firstButton(root, 'sbc-paywall-plans');
    const binder = createEventBinder(root, () => {});
    let renders = 0;
    bindEcosystemEvents(app, root, binder.on, () => { renders += 1; });

    await root.dispatch('sbc-iap-restore', {});
    assertBusy(restoreBtn, 'Restoring');
    await root.dispatch('sbc-iap-restore', {});
    assert.equal(restoreCalls, 1);
    gate.resolve();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(restoreCalls, 1);
    assert.ok(selectStoreState(app.store).notifications.some((n) => String(n['message']).includes('Restored 2 purchases')));
    assert.ok(tracked.includes('billing:iap_restore'));
    assertIdle(restoreBtn, 'Restore Store Purchases');
    assert.ok(restoreBtn.focusCalls >= 1);
    assert.ok(renders >= 1);
    binder.unbind();

    const emptyRoot = createFeedbackRoot({
      'sbc-paywall-plans': { buttons: [{ label: 'Restore Store Purchases', attrs: { 'data-action': 'restore' } }] },
    });
    const emptyApp: ComposerApp = { ...base, billing: { ...base.billing, restorePurchases: async () => [] } };
    const emptyBinder = createEventBinder(emptyRoot, () => {});
    bindEcosystemEvents(emptyApp, emptyRoot, emptyBinder.on, () => {});
    await emptyRoot.dispatch('sbc-iap-restore', {});
    await flushMicrotasks();
    assert.ok(selectStoreState(emptyApp.store).notifications.some((n) => String(n['message']) === 'No purchases to restore'));
    assertIdle(firstButton(emptyRoot, 'sbc-paywall-plans'), 'Restore Store Purchases');
    emptyBinder.unbind();

    const failRoot = createFeedbackRoot({
      'sbc-paywall-plans': { buttons: [{ label: 'Restore Store Purchases', attrs: { 'data-action': 'restore' } }] },
    });
    const failApp: ComposerApp = { ...base, billing: { ...base.billing, restorePurchases: async () => { throw new Error('store offline'); } } };
    const failBinder = createEventBinder(failRoot, () => {});
    bindEcosystemEvents(failApp, failRoot, failBinder.on, () => {});
    await failRoot.dispatch('sbc-iap-restore', {});
    await flushMicrotasks();
    assert.ok(selectStoreState(failApp.store).notifications.some((n) => String(n['message']).includes('Restore failed: store offline')));
    assertIdle(firstButton(failRoot, 'sbc-paywall-plans'), 'Restore Store Purchases');
    assert.ok(firstButton(failRoot, 'sbc-paywall-plans').focusCalls >= 1);
    failBinder.unbind();
  });

  it('shows pending feedback for scheduleRecording and triggerLibraryScan with settled outcomes and failure toasts', async () => {
    const tracked: string[] = [];
    const base = await bootApp({}, tracked);
    const recordGate = createDeferred();
    const scanGate = createDeferred();
    let recordCalls = 0;
    let scanCalls = 0;
    const app: ComposerApp = {
      ...base,
      scheduleRecording: async (input) => {
        recordCalls += 1;
        await recordGate.promise;
        return base.scheduleRecording(input);
      },
      triggerLibraryScan: async () => {
        scanCalls += 1;
        await scanGate.promise;
        return base.triggerLibraryScan();
      },
    };
    const root = createFeedbackRoot({
      'sbc-live-tv-guide': {
        buttons: [
          { label: 'Record', attrs: { 'data-action': 'record', 'data-program': 'p1' } },
          { label: 'Record', attrs: { 'data-action': 'record', 'data-program': 'p2' } },
        ],
      },
      'sbc-admin-dashboard': { buttons: [{ label: 'Scan All Media Libraries', attrs: { 'data-action': 'refresh-library' } }] },
    });
    const binder = createEventBinder(root, () => {});
    let renders = 0;
    bindEcosystemEvents(app, root, binder.on, () => { renders += 1; });

    const recordDetail = { action: 'record', programId: 'p1', channelId: 'ch-1', name: 'Live' };
    await root.dispatch('sbc-livetv-action', recordDetail);
    const recordBtn = root.buttons['sbc-live-tv-guide']?.[0];
    const otherRecord = root.buttons['sbc-live-tv-guide']?.[1];
    assert.ok(recordBtn && otherRecord);
    assertBusy(recordBtn, 'Scheduling');
    assertIdle(otherRecord, 'Record');
    await root.dispatch('sbc-livetv-action', recordDetail);
    assert.equal(recordCalls, 1);
    recordGate.resolve();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(recordCalls, 1);
    assert.ok(selectStoreState(app.store).notifications.some((n) => String(n['message']).includes('Timer scheduled')));
    assertIdle(recordBtn, 'Record');
    assert.ok(recordBtn.focusCalls >= 1);

    await root.dispatch('sbc-admin-action', { action: 'refresh-library' });
    const scanBtn = firstButton(root, 'sbc-admin-dashboard');
    assertBusy(scanBtn, 'Scanning');
    await root.dispatch('sbc-admin-action', { action: 'refresh-library' });
    assert.equal(scanCalls, 1);
    scanGate.resolve();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(scanCalls, 1);
    assert.ok(selectStoreState(app.store).notifications.some((n) => String(n['message']).includes('Library scan started')));
    assertIdle(scanBtn, 'Scan All Media Libraries');
    assert.ok(scanBtn.focusCalls >= 1);
    assert.ok(renders >= 2);
    binder.unbind();

    const failRoot = createFeedbackRoot({
      'sbc-live-tv-guide': { buttons: [{ label: 'Record', attrs: { 'data-action': 'record', 'data-program': 'p1' } }] },
      'sbc-admin-dashboard': { buttons: [{ label: 'Scan All Media Libraries', attrs: { 'data-action': 'refresh-library' } }] },
    });
    const failApp: ComposerApp = {
      ...base,
      scheduleRecording: async () => { throw new Error('DVR busy'); },
      triggerLibraryScan: async () => { throw new Error('server offline'); },
    };
    const failBinder = createEventBinder(failRoot, () => {});
    bindEcosystemEvents(failApp, failRoot, failBinder.on, () => {});
    await failRoot.dispatch('sbc-livetv-action', recordDetail);
    await failRoot.dispatch('sbc-admin-action', { action: 'refresh-library' });
    await flushMicrotasks();
    assert.ok(selectStoreState(failApp.store).notifications.some((n) => String(n['message']).includes('Recording failed: DVR busy')));
    assert.ok(selectStoreState(failApp.store).notifications.some((n) => String(n['message']).includes('Library scan failed: server offline')));
    assertIdle(firstButton(failRoot, 'sbc-live-tv-guide'), 'Record');
    assertIdle(firstButton(failRoot, 'sbc-admin-dashboard'), 'Scan All Media Libraries');
    assert.ok(tracked.includes('livetv:record_failed'));
    assert.ok(tracked.includes('admin:library_scan_failed'));
    failBinder.unbind();
  });
});

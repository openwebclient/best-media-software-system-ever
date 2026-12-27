import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  beginPendingFeedback, claimPending, errorMessage, focusViewContainer, runFeedbackAction,
} from '../actionFeedback.ts';
import {
  assertBusy, assertIdle, createDeferred, createFeedbackRoot, firstButton, flushMicrotasks,
} from '../../__tests__/feedbackTestDom.ts';

describe('actionFeedback', () => {
  it('marks the matching shadow button busy immediately, restores it, and focuses it', () => {
    const root = createFeedbackRoot({
      'sbc-live-tv-guide': {
        buttons: [
          { label: 'Record', attrs: { 'data-action': 'record', 'data-program': 'p1' } },
          { label: 'Record', attrs: { 'data-action': 'record', 'data-program': 'p2' } },
        ],
      },
    });
    const first = firstButton(root, 'sbc-live-tv-guide');
    const second = root.buttons['sbc-live-tv-guide']?.[1];
    assert.ok(second);

    const pending = beginPendingFeedback(
      root,
      { tag: 'sbc-live-tv-guide', selector: 'button[data-action="record"]', matchAttr: 'data-program', matchValue: 'p2' },
      'Scheduling…',
    );
    assertIdle(first, 'Record');
    assertBusy(second, 'Scheduling');
    assert.equal(root.queryComponent('sbc-live-tv-guide')?.['aria-busy'], 'true');

    pending.restore();
    assertIdle(second, 'Record');
    assert.equal(root.queryComponent('sbc-live-tv-guide')?.['aria-busy'], 'false');

    pending.focus();
    assert.equal(second.focusCalls, 1);
  });

  it('runs async work with double-fire guard, settled render, focus retention, and error surfacing', async () => {
    const root = createFeedbackRoot({
      'sbc-paywall-plans': { buttons: [{ label: 'Restore Store Purchases', attrs: { 'data-action': 'restore' } }] },
    });
    const button = firstButton(root, 'sbc-paywall-plans');
    const gate = createDeferred();
    const pending = new Set<string>();
    const errors: string[] = [];
    let calls = 0;
    let renders = 0;

    const firstRun = runFeedbackAction({
      pending, key: 'billing:iap_restore', rootContainer: root,
      target: { tag: 'sbc-paywall-plans', selector: 'button[data-action="restore"]' },
      busyLabel: 'Restoring…',
      action: async () => { calls += 1; await gate.promise; },
      onError: (message) => errors.push(message),
      renderView: () => { renders += 1; },
      focus: 'control',
    });

    assertBusy(button, 'Restoring');
    assert.equal(claimPending(pending, 'billing:iap_restore'), false);
    await runFeedbackAction({
      pending, key: 'billing:iap_restore', rootContainer: root,
      target: { tag: 'sbc-paywall-plans', selector: 'button[data-action="restore"]' },
      busyLabel: 'Restoring…',
      action: async () => { calls += 1; },
      onError: (message) => errors.push(message),
    });
    assert.equal(calls, 1);

    gate.resolve();
    await firstRun;
    await flushMicrotasks();
    assert.equal(calls, 1);
    assert.equal(errors.length, 0);
    assert.equal(renders, 1);
    assertIdle(button, 'Restore Store Purchases');
    assert.equal(button.focusCalls, 1);
    assert.equal(pending.has('billing:iap_restore'), false);

    await runFeedbackAction({
      pending, key: 'billing:fail', rootContainer: root,
      target: { tag: 'sbc-paywall-plans', selector: 'button[data-action="restore"]' },
      busyLabel: 'Restoring…',
      action: async () => { throw new Error('store offline'); },
      onError: (message) => errors.push(message),
      renderView: () => { renders += 1; },
    });
    assert.deepEqual(errors, ['store offline']);
    assert.equal(renders, 2);
    assertIdle(button, 'Restore Store Purchases');
    assert.equal(button.focusCalls, 2);
  });

  it('focuses the view host for navigation outcomes and tolerates absent DOM nodes', async () => {
    const root = createFeedbackRoot({});
    focusViewContainer(root);
    assert.equal(root.view.focusCalls, 1);

    const noop = beginPendingFeedback(root, { tag: 'sbc-metadata-editor', selector: 'button' }, 'Saving…');
    noop.restore();
    noop.focus();
    assert.equal(root.view.focusCalls, 2);
    assert.equal(errorMessage('plain'), 'plain');
    assert.equal(errorMessage(''), 'unknown error');
  });
});

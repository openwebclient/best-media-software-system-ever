import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_NOTIFICATION_AUTO_DISMISS_MS,
  createNotificationAutoDismiss,
  resolveNotificationAutoDismissMs,
} from '../notificationAutoDismiss.ts';

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('notificationAutoDismiss', () => {
  it('uses the constant default and resolves configurable timeouts safely', () => {
    assert.equal(DEFAULT_NOTIFICATION_AUTO_DISMISS_MS, 5000);
    assert.equal(resolveNotificationAutoDismissMs(undefined), 5000);
    assert.equal(resolveNotificationAutoDismissMs('bad'), 5000);
    assert.equal(resolveNotificationAutoDismissMs(-5), 0);
    assert.equal(resolveNotificationAutoDismissMs('12.9'), 12);
    assert.equal(resolveNotificationAutoDismissMs(0), 0);
  });

  it('dispatches dismiss after the configured timeout without resetting on repeated syncs', async () => {
    const dismissed: string[] = [];
    const ctl = createNotificationAutoDismiss({ timeoutMs: 15, dispatch: (id) => dismissed.push(id) });
    ctl.sync([{ id: 'n-1' }, { id: 'n-2' }]);
    await wait(7);
    ctl.sync([{ id: 'n-1' }, { id: 'n-2' }]);
    await wait(20);
    assert.deepEqual(dismissed.sort(), ['n-1', 'n-2']);
    ctl.destroy();
  });

  it('clears timers for removed notifications, respects 0, and destroys cleanly', async () => {
    const dismissed: string[] = [];
    const ctl = createNotificationAutoDismiss({ timeoutMs: 12, dispatch: (id) => dismissed.push(id) });
    ctl.sync([{ id: 'keep' }, { id: 'removed' }]);
    ctl.sync([{ id: 'keep' }]);
    await wait(25);
    assert.deepEqual(dismissed, ['keep']);

    const disabled = createNotificationAutoDismiss({ timeoutMs: 0, dispatch: (id) => dismissed.push(id) });
    disabled.sync([{ id: 'pinned' }]);
    await wait(20);
    assert.deepEqual(dismissed, ['keep']);
    disabled.destroy();

    const cleaned = createNotificationAutoDismiss({ timeoutMs: 12, dispatch: (id) => dismissed.push(id) });
    cleaned.sync([{ id: 'gone' }]);
    cleaned.destroy();
    await wait(25);
    assert.deepEqual(dismissed, ['keep']);
  });
});

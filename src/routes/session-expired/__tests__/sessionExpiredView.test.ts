import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderSessionExpiredView } from '../sessionExpiredView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('sessionExpiredView', () => {
  it('renders <sbc-compliance-gate> with session-expired config', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderSessionExpiredView({ app, view: 'session-expired', route: { path: '/session-expired', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-COMPLIANCE-GATE');
    assert.ok(el && isRecord(el['config']) && el['config']['kind'] === 'session-expired');
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderForceUpdateView } from '../forceUpdateView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('forceUpdateView', () => {
  it('renders <sbc-compliance-gate> with force-update config', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderForceUpdateView({ app, view: 'force-update', route: { path: '/force-update', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-COMPLIANCE-GATE');
    assert.ok(el && isRecord(el['config']) && el['config']['kind'] === 'force-update');
  });
});

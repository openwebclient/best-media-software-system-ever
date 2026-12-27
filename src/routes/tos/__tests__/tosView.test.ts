import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderTosView } from '../tosView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('tosView', () => {
  it('renders <sbc-compliance-gate> with tos config', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderTosView({ app, view: 'tos', route: { path: '/tos', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-COMPLIANCE-GATE');
    assert.ok(el && isRecord(el['config']) && el['config']['kind'] === 'tos');
  });
});

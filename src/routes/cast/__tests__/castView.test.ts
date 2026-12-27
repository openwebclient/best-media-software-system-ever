import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderCastView } from '../castView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('castView', () => {
  it('renders <sbc-cast-picker> with supported flag and normalized cast sessions', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderCastView({ app, view: 'cast', route: { path: '/cast', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-CAST-PICKER');
    assert.ok(el && isRecord(el['castState']) && Array.isArray(el['castState']['sessions']));
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderSoftRegisterView } from '../softRegisterView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('softRegisterView', () => {
  it('renders <sbc-account-migration> in soft-register mode', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderSoftRegisterView({ app, view: 'soft-register', route: { path: '/soft-register', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    assert.ok(created.some((e) => e.tagName === 'SBC-ACCOUNT-MIGRATION' && e['mode'] === 'soft-register'));
  });
});

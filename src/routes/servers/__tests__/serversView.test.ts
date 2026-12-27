import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderServersView } from '../serversView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('serversView', () => {
  it('renders <sbc-server-switcher> with saved servers or primary backend fallback', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderServersView({ app, view: 'servers', route: { path: '/servers', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-SERVER-SWITCHER');
    assert.ok(el && Array.isArray(el['servers']) && el['servers'].length >= 1);
  });
});

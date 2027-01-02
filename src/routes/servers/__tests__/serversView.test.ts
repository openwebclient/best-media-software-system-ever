import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderServersView } from '../serversView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('serversView', () => {
  it('redirects /servers to /settings?tab=servers while preserving reauth and next params', async () => {
    const { app, viewHost } = await createRouteTestHarness();
    renderServersView({
      app,
      view: 'servers',
      route: { path: '/servers', params: {}, query: { reauth: '1', next: '/player/ep-1' }, matched: null },
      state: app.store.getState(),
      viewHost,
    });
    assert.equal(app.router.getCurrent().path, '/settings');
    assert.equal(app.router.getCurrent().query['tab'], 'servers');
    assert.equal(app.router.getCurrent().query['reauth'], '1');
    assert.equal(app.router.getCurrent().query['next'], '/player/ep-1');
  });
});

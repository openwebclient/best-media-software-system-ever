import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderOpenMediaView } from '../openMediaView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('openMediaView', () => {
  it('renders /open-media header and <sbc-source-launcher>', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderOpenMediaView({ app, view: 'open-media', route: { path: '/open-media', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    assert.ok(created.some((e) => e.tagName === 'SBC-SOURCE-LAUNCHER' && e['eventBus'] === app.eventBus));
  });
});

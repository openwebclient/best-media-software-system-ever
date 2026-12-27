import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderLiveTvView } from '../liveTvView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('liveTvView', () => {
  it('renders /live-tv guide with channels, EPG programs, and backend DVR capability', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderLiveTvView({ app, view: 'live-tv', route: { path: '/live-tv', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const guide = created.find((e) => e.tagName === 'SBC-LIVE-TV-GUIDE');
    assert.ok(guide);
    assert.equal(guide['supportsDvr'], app.backend.capabilities.dvrTimers);
    assert.ok(Array.isArray(guide['channels']) && guide['channels'].length > 0);
  });
});

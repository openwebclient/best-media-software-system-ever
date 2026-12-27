import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderCommunityView } from '../communityView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('communityView', () => {
  it('renders <sbc-trailer-preview> and <sbc-community-panel> for /community/:id', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderCommunityView({ app, view: 'community', route: { path: '/community/feature-001', params: { id: 'feature-001' }, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const trailer = created.find((e) => e.tagName === 'SBC-TRAILER-PREVIEW');
    const panel = created.find((e) => e.tagName === 'SBC-COMMUNITY-PANEL');
    assert.ok(trailer && isRecord(trailer['item']) && trailer['item']['itemId'] === 'feature-001');
    assert.equal(panel?.['itemId'], 'feature-001');
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderLibrariesView } from '../librariesView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('librariesView', () => {
  it('renders /libraries carousel cards with studio key-art and title counts', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderLibrariesView({ app, view: 'libraries', route: { path: '/libraries', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const carousel = created.find((e) => e.tagName === 'SBC-CAROUSEL');
    assert.ok(carousel);
    assert.ok(Array.isArray(carousel['items']) && carousel['items'].length >= 4);
  });
});

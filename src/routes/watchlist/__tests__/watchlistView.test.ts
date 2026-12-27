import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderWatchlistView } from '../watchlistView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('watchlistView', () => {
  it('renders empty state callout when watchlist is empty and visible carousel when populated', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderWatchlistView({ app, view: 'watchlist', route: { path: '/watchlist', params: {}, query: {}, matched: null }, state: { ...app.store.getState(), watchlist: [] }, viewHost });
      assert.ok(created.some((e) => e['className'] === 'bmsse-empty-card'));

      created.length = 0;
      renderWatchlistView({ app, view: 'watchlist', route: { path: '/watchlist', params: {}, query: {}, matched: null }, state: { ...app.store.getState(), watchlist: [{ id: 'feature-001', title: 'Sintel' }] }, viewHost });
      const carousel = created.find((e) => e.tagName === 'SBC-CAROUSEL');
      assert.ok(carousel && Array.isArray(carousel['items']) && carousel['items'].length === 1);
    });
  });
});

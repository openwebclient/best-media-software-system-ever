import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderBrowseView } from '../browseView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('browseView', () => {
  it('renders /browse with genre filter pills, load-test scale toggles, and live recycler rail filtering', async () => {
    const { app, viewHost, created, clickHandlers, runWithDocument } = await createRouteTestHarness();

    await runWithDocument(() => {
      renderBrowseView({ app, view: 'browse', route: { path: '/browse', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });

      const rail = created.find((e) => e.tagName === 'SBC-RECYCLER-RAIL');
      assert.ok(rail);
      const initialCount = Array.isArray(rail['items']) ? rail['items'].length : 0;
      assert.ok(initialCount >= 25);

      const filterRows = created.filter((e) => e['className'] === 'bmsse-filter-row');
      assert.equal(filterRows.length, 2);
      const genreRow = filterRows[0];
      const scaleRow = filterRows[1];
      assert.ok(genreRow && scaleRow);

      const makeClick = (dataset: Record<string, string>): Event => {
        const ev = new Event('click');
        Object.defineProperty(ev, 'target', { value: { closest: () => ({ dataset }) } });
        return ev;
      };

      clickHandlers.get(genreRow)?.(makeClick({ category: 'combat' }));
      assert.match(String(rail['titleText']), /^COMBAT \(\d+\)$/);
      assert.ok(Array.isArray(rail['items']) && rail['items'].length > 0 && rail['items'].length < initialCount);

      clickHandlers.get(genreRow)?.(makeClick({ category: 'all' }));
      for (const scale of [0, 108, 250, 500]) {
        clickHandlers.get(scaleRow)?.(makeClick({ scale: String(scale) }));
        assert.equal(Array.isArray(rail['items']) ? rail['items'].length : 0, initialCount + scale);
      }
    });
  });

  it('adds exact 0 / 108 / 250 / 500 clones on top of >= 54-item live catalogs', async () => {
    const { app, viewHost, created, clickHandlers, runWithDocument } = await createRouteTestHarness();
    const liveItems = Array.from({ length: 54 }, (_, idx) => ({
      id: `live-item-${idx + 1}`,
      title: `Live Jellyfin Title ${idx + 1}`,
      kind: 'Movie',
      genres: ['Sci-Fi'],
    }));
    const baseState = app.store.getState();
    const liveState = {
      ...baseState,
      catalog: {
        ...baseState.catalog,
        rails: [{ id: 'live-rail', title: 'Live Library', items: liveItems }],
      },
    };

    await runWithDocument(() => {
      renderBrowseView({ app, view: 'browse', route: { path: '/browse', params: {}, query: {}, matched: null }, state: liveState, viewHost });

      const rail = created.find((e) => e.tagName === 'SBC-RECYCLER-RAIL');
      assert.ok(rail);
      const scaleRow = created.filter((e) => e['className'] === 'bmsse-filter-row')[1];
      assert.ok(scaleRow);

      const makeClick = (dataset: Record<string, string>): Event => {
        const ev = new Event('click');
        Object.defineProperty(ev, 'target', { value: { closest: () => ({ dataset }) } });
        return ev;
      };

      for (const scale of [0, 108, 250, 500]) {
        clickHandlers.get(scaleRow)?.(makeClick({ scale: String(scale) }));
        assert.equal(Array.isArray(rail['items']) ? rail['items'].length : 0, 54 + scale);
      }
    });
  });
});

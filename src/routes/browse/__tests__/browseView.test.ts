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
      clickHandlers.get(scaleRow)?.(makeClick({ scale: '108' }));
      assert.equal(Array.isArray(rail['items']) ? rail['items'].length : 0, 108);

      clickHandlers.get(scaleRow)?.(makeClick({ scale: '250' }));
      assert.equal(Array.isArray(rail['items']) ? rail['items'].length : 0, 250);
    });
  });
});

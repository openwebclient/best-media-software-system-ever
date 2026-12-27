import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { selectCatalogState, selectIsItemInWatchlist } from '#selectors';
import { isRecord, requireHeroId } from '#test-fixtures';
import { renderDetailsView } from '../detailsView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('detailsView', () => {
  it('resolves watchlist status, series episodes, and live channel details for /details/:id', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    const heroId = requireHeroId(selectCatalogState(app.store.getState()).hero);
    const initialListed = selectIsItemInWatchlist(app.store.getState(), heroId);
    await app.toggleWatchlist({ id: heroId, title: 'Hero' });

    await runWithDocument(() => {
      renderDetailsView({ app, view: 'details', route: { path: `/details/${heroId}`, params: { id: heroId }, query: {}, matched: null }, state: app.store.getState(), viewHost });
      const heroEl = created.find((e) => e.tagName === 'SBC-CONTENT-DETAILS');
      assert.equal(heroEl?.['inWatchlist'], !initialListed);

      created.length = 0;
      renderDetailsView({ app, view: 'details', route: { path: '/details/series-002', params: { id: 'series-002' }, query: {}, matched: null }, state: app.store.getState(), viewHost });
      const series = created.find((e) => e.tagName === 'SBC-CONTENT-DETAILS')?.['item'];
      assert.equal(isRecord(series) ? series['contentKind'] : undefined, 'series');

      created.length = 0;
      renderDetailsView({ app, view: 'details', route: { path: '/details/ch-101', params: { id: 'ch-101' }, query: {}, matched: null }, state: app.store.getState(), viewHost });
      const live = created.find((e) => e.tagName === 'SBC-CONTENT-DETAILS')?.['item'];
      assert.equal(isRecord(live) ? live['contentKind'] : undefined, 'live');
    });
  });
});

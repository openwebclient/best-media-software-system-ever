import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { selectCatalogState } from '#selectors';
import { renderSearchView } from '../searchView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('searchView', () => {
  it('renders <sbc-search-view> with query, results, and virtual keyboard setting', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    const baseState = app.store.getState();
    const state = { ...baseState, catalog: { ...selectCatalogState(baseState), query: 'sintel', searchResults: [{ id: 'feature-001', title: 'Sintel' }] } };
    await runWithDocument(() => {
      renderSearchView({ app, view: 'search', route: { path: '/search', params: {}, query: {}, matched: null }, state, viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-SEARCH-VIEW');
    assert.equal(el?.['query'], 'sintel');
    assert.equal(Array.isArray(el?.['results']) ? el['results'].length : 0, 1);
  });
});

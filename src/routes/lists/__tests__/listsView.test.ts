import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderListsView } from '../listsView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('listsView', () => {
  it('renders <sbc-custom-lists> with default custom list data', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderListsView({ app, view: 'lists', route: { path: '/lists', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-CUSTOM-LISTS');
    assert.ok(el && Array.isArray(el['lists']) && el['lists'].length >= 1);
  });
});

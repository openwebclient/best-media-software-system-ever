import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderLibraryView } from '../libraryView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('libraryView', () => {
  it('renders /library/:id collection details for VOD libraries and Live TV channels', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderLibraryView({ app, view: 'library', route: { path: '/library/lib-movies', params: { id: 'lib-movies' }, query: {}, matched: null }, state: app.store.getState(), viewHost });
      const moviesCol = created.find((e) => e.tagName === 'SBC-CONTENT-DETAILS')?.['item'];
      assert.ok(isRecord(moviesCol) && moviesCol['contentKind'] === 'collection');
      assert.ok(Array.isArray(moviesCol['collectionItems']) && moviesCol['collectionItems'].length > 0);

      created.length = 0;
      renderLibraryView({ app, view: 'library', route: { path: '/library/lib-livetv', params: { id: 'lib-livetv' }, query: {}, matched: null }, state: app.store.getState(), viewHost });
      const liveCol = created.find((e) => e.tagName === 'SBC-CONTENT-DETAILS')?.['item'];
      assert.ok(isRecord(liveCol) && liveCol['contentKind'] === 'collection');
      assert.ok(Array.isArray(liveCol['collectionItems']) && liveCol['collectionItems'].length > 0);
    });
  });
});

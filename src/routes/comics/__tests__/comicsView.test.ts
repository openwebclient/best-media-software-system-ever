import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderComicsView } from '../comicsView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('comicsView', () => {
  it('renders /comics volume picker and initializes <sbc-book-reader>', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderComicsView({ app, view: 'comics', route: { path: '/comics', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const reader = created.find((e) => e.tagName === 'SBC-BOOK-READER');
    assert.ok(reader);
    assert.ok(isRecord(reader['bookState']) && typeof reader['bookState']['title'] === 'string');
  });
});

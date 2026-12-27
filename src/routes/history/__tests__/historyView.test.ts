import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderHistoryView } from '../historyView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('historyView', () => {
  it('renders empty callout when history is empty and carousel when items are recorded', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderHistoryView({ app, view: 'history', route: { path: '/history', params: {}, query: {}, matched: null }, state: { ...app.store.getState(), watchHistory: [] }, viewHost });
      assert.ok(created.some((e) => e['className'] === 'bmsse-empty-card'));

      app.store.dispatch('HISTORY/RECORD', { id: 'feature-001', title: 'Sintel' });
      created.length = 0;
      renderHistoryView({ app, view: 'history', route: { path: '/history', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
      const carousel = created.find((e) => e.tagName === 'SBC-CAROUSEL');
      assert.ok(carousel && Array.isArray(carousel['items']) && carousel['items'].length === 1);
    });
  });
});

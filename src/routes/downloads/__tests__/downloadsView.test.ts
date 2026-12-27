import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderDownloadsView } from '../downloadsView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('downloadsView', () => {
  it('renders <sbc-downloads-panel> with queued downloads from app.downloads', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await app.downloads.queueDownload({ id: 'feature-001', title: 'Sintel' });
    await runWithDocument(() => {
      renderDownloadsView({ app, view: 'downloads', route: { path: '/downloads', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-DOWNLOADS-PANEL');
    assert.ok(el && Array.isArray(el['downloads']) && el['downloads'].length >= 1);
  });
});

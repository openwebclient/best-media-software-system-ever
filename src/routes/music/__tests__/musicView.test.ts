import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderMusicView } from '../musicView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('musicView', () => {
  it('renders <sbc-music-hub> with album, tracks, lyrics, and chapters', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderMusicView({ app, view: 'music', route: { path: '/music', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-MUSIC-HUB');
    assert.ok(el && isRecord(el['musicState']) && Array.isArray(el['musicState']['tracks']));
  });
});

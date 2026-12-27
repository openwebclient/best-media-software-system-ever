import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { selectCatalogFromStore } from '#selectors';
import { requireHeroId } from '#test-fixtures';
import type { PlayerMountContext } from '#types';
import { renderPlayerView } from '../playerView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('playerView', () => {
  it('mounts <sbc-video-player> and delegates playback context cleanly', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    const heroId = requireHeroId(selectCatalogFromStore(app.store).hero);
    await app.playItem(heroId);

    const playerContext: PlayerMountContext = { el: null, loadedStreamUrl: null };
    await runWithDocument(() => {
      const mounted = renderPlayerView({
        app,
        view: 'player',
        route: { path: `/player/${heroId}`, params: { id: heroId }, query: {}, matched: null },
        state: app.store.getState(),
        viewHost,
        playerContext,
      });
      assert.equal(mounted, true);
      assert.ok(created.some((e) => e.tagName === 'SBC-VIDEO-PLAYER'));
    });
  });
});

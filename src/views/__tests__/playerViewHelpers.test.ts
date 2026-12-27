import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter, type SbcVideoPlayer } from 'shared-browser-client-components';
import { createMediaApp } from '#src/createMediaApp';
import { createTargetConfigFixture, isRecord } from '#test-fixtures';
import { renderPlayerView, teardownHostVideos, teardownPlayerContext } from '../playerViewHelpers.ts';
import type { PlayerMountContext } from "../types/index.ts";

function isHtmlElement(v: unknown): v is HTMLElement {
  return isRecord(v);
}

function isVideoPlayer(v: unknown): v is SbcVideoPlayer {
  return isRecord(v) && 'playerState' in v;
}

describe('playerViewHelpers', () => {
  it('should safely handle null viewHost and empty playerContext during teardown', async () => {
    teardownHostVideos(null);
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();

    const ctx: PlayerMountContext = { el: null, loadedStreamUrl: 'https://example.com/v.m3u8' };
    teardownPlayerContext(ctx, app);
    assert.equal(ctx.el, null);
  });

  it('should preserve resolved player duration and tracks across store ticks and live subtitleTracks=["off"]', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();

    const playerEl: unknown = {
      playerState: { status: 'playing', positionSec: 5, durationSec: 180, audioTracks: ['en', 'ja'], subtitleTracks: ['off', 'en'], autoplayNext: true },
      loadMedia: async () => {},
    };
    assert.ok(isVideoPlayer(playerEl));
    const viewHost: unknown = { contains: (n: unknown) => n === playerEl };
    assert.ok(isHtmlElement(viewHost));

    const ctx: PlayerMountContext = { el: playerEl, loadedStreamUrl: 'https://cdn.example/video.mp4' };
    renderPlayerView(app, app.store.getState(), viewHost, ctx);

    assert.equal(playerEl.playerState.durationSec, 180);
    assert.deepEqual(playerEl.playerState.audioTracks, ['en', 'ja']);
    assert.deepEqual(playerEl.playerState.subtitleTracks, ['off', 'en']);
    assert.equal(playerEl.playerState.autoplayNext, true);

    await app.playNetworkUrl('https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', { title: 'OpenLive News 24', isLive: true });
    assert.deepEqual(app.playback.getState().subtitleTracks, ['off']);

    const liveCtx: PlayerMountContext = { el: playerEl, loadedStreamUrl: null };
    renderPlayerView(app, app.store.getState(), viewHost, liveCtx);
    assert.deepEqual(playerEl.playerState.subtitleTracks, ['off']);

    renderPlayerView(app, app.store.getState(), viewHost, liveCtx);
    assert.deepEqual(playerEl.playerState.subtitleTracks, ['off']);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import type { SbcVideoPlayer } from '@openwebclient/ui-player';
import { createMediaApp } from '#app/createMediaApp';
import { selectPlaybackState } from '#selectors';
import { createTargetConfigFixture, isRecord } from '#test-fixtures';
import { renderPlayerView, teardownHostVideos, teardownPlayerContext } from '../playerView.ts';
import type { PlayerMountContext } from "#types";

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

function mountDocument(requests: Array<Record<string, unknown>>, created: Array<Record<string, unknown>>) {
  const prevDoc = globalThis.document;
  Reflect.set(globalThis, 'document', {
    createElement: (tag: string) => {
      const el: Record<string, unknown> = {
        tagName: tag.toUpperCase(),
        setAttribute: () => {},
        appendChild: (c: unknown) => c,
        querySelectorAll: () => [],
      };
      if (tag === 'sbc-video-player') {
        el['loadMedia'] = async (req: Record<string, unknown>) => { requests.push(req); };
      }
      created.push(el);
      return el;
    },
  });
  return () => { Reflect.set(globalThis, 'document', prevDoc); };
}

function createViewHost(children: Array<Record<string, unknown>>) {
  return {
    innerHTML: '',
    contains: (n: unknown) => children.some((c) => c === n),
    appendChild: (el: Record<string, unknown>) => { children.push(el); return el; },
    setAttribute: () => {},
    getAttribute: () => null,
    querySelectorAll: () => [],
  };
}

describe('playerViewHelpers cold route, error, and phantom-state guards', () => {
  it('renders hydrated /player/ep-201 context and loads the resolved stream into sbc-video-player', async () => {
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/player/ep-201' } },
    });
    await app.boot();

    const requests: Array<Record<string, unknown>> = [];
    const created: Array<Record<string, unknown>> = [];
    const children: Array<Record<string, unknown>> = [];
    const viewHostUnknown: unknown = createViewHost(children);
    assert.ok(isHtmlElement(viewHostUnknown));
    const restore = mountDocument(requests, created);
    try {
      const ctx: PlayerMountContext = { el: null, loadedStreamUrl: null };
      renderPlayerView(app, app.store.getState(), viewHostUnknown, ctx);
      assert.ok(isVideoPlayer(ctx.el));
      assert.equal(ctx.el.playerState.item?.id, 'ep-201');
      assert.equal(ctx.el.playerState.status, 'playing');
      assert.ok(ctx.loadedStreamUrl && ctx.loadedStreamUrl.length > 0);
      assert.equal(requests.length, 1);
      assert.equal(requests[0]?.['streamUrl'], app.getLastPlaybackInfo()?.streamUrl);
      assert.equal(requests[0]?.['autoplay'], true);
      const header = created.find((el) => el['className'] === 'bmsse-panel-header');
      assert.match(String(header?.['innerHTML'] ?? ''), /Mad Scientist/);
    } finally {
      restore();
    }
  });

  it('renders an explicit sbc-error-screen instead of a blank player for invalid player IDs', async () => {
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/player/no-such-episode' } },
    });
    await app.boot();

    const requests: Array<Record<string, unknown>> = [];
    const created: Array<Record<string, unknown>> = [];
    const children: Array<Record<string, unknown>> = [];
    const viewHostUnknown: unknown = createViewHost(children);
    assert.ok(isHtmlElement(viewHostUnknown));
    const restore = mountDocument(requests, created);
    try {
      const ctx: PlayerMountContext = { el: null, loadedStreamUrl: null };
      renderPlayerView(app, app.store.getState(), viewHostUnknown, ctx);
      const errorEl = created.find((el) => el['tagName'] === 'SBC-ERROR-SCREEN');
      assert.ok(errorEl);
      const errorInfo = errorEl['errorInfo'];
      assert.equal(isRecord(errorInfo) ? errorInfo['code'] : undefined, 'ERR_NOT_FOUND');
      assert.match(String(isRecord(errorInfo) ? errorInfo['message'] : ''), /no-such-episode/);
      assert.equal(created.some((el) => el['tagName'] === 'SBC-VIDEO-PLAYER'), false);
      assert.equal(ctx.el, null);
    } finally {
      restore();
    }
  });

  it('never displays phantom PLAYING when playback state has no source', async () => {
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await app.boot();
    app.playback.load({ id: 'ghost-ep', title: 'Ghost Episode' });
    assert.equal(selectPlaybackState(app.playback).status, 'playing');

    const requests: Array<Record<string, unknown>> = [];
    const created: Array<Record<string, unknown>> = [];
    const children: Array<Record<string, unknown>> = [];
    const viewHostUnknown: unknown = createViewHost(children);
    assert.ok(isHtmlElement(viewHostUnknown));
    const restore = mountDocument(requests, created);
    try {
      const ctx: PlayerMountContext = { el: null, loadedStreamUrl: null };
      renderPlayerView(app, app.store.getState(), viewHostUnknown, ctx);
      assert.ok(isVideoPlayer(ctx.el));
      assert.equal(ctx.el.playerState.status, 'idle');
      assert.equal(requests.length, 0);
    } finally {
      restore();
    }
  });

  it('forwards Jellyfin subtitle URLs, fallback URLs, burn-in flag, and subtitleTracks on initial loadMedia', async () => {
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/player/ep-201' } },
    });
    await app.boot();
    const baseInfo = app.getLastPlaybackInfo();
    assert.ok(baseInfo);
    const testApp = {
      ...app,
      getLastPlaybackInfo: () => ({
        ...baseInfo,
        subtitlesUrl: 'https://jf.example/sub/en.vtt',
        subtitleFallbackUrls: ['https://jf.example/sub/en.srt'],
        subtitleRequiresServerBurnIn: true,
        subtitleTrackDescriptors: [{ id: 'en', index: 2, language: 'en', deliveryUrl: 'https://jf.example/sub/en.vtt' }],
      }),
    };

    const requests: Array<Record<string, unknown>> = [];
    const created: Array<Record<string, unknown>> = [];
    const viewHostUnknown: unknown = createViewHost([]);
    assert.ok(isHtmlElement(viewHostUnknown));
    const restore = mountDocument(requests, created);
    try {
      renderPlayerView(testApp, testApp.store.getState(), viewHostUnknown, { el: null, loadedStreamUrl: null });
      assert.equal(requests.length, 1);
      assert.equal(requests[0]?.['subtitlesUrl'], 'https://jf.example/sub/en.vtt');
      assert.deepEqual(requests[0]?.['subtitleFallbackUrls'], ['https://jf.example/sub/en.srt']);
      assert.equal(requests[0]?.['subtitleRequiresServerBurnIn'], true);
      assert.deepEqual(requests[0]?.['subtitleTracks'], [{ id: 'en', index: 2, language: 'en', deliveryUrl: 'https://jf.example/sub/en.vtt' }]);
    } finally {
      restore();
    }
  });
});

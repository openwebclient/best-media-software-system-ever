import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { PLAYER_TRACK_KIND } from '@openwebclient/app-kit/player';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { selectCatalogState, selectStoreState } from '#selectors';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture, requireHeroId } from '#test-fixtures';
import type { ComposerApp } from '#types';
import { switchPlayerTrack } from '../switchPlayerTrack.ts';

describe('switchPlayerTrack', () => {
  let app: ComposerApp;

  beforeEach(async () => {
    app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await app.boot();
  });

  it('routes .ass sidecar subtitles, off burn-in clearing, and numeric audio indices via createPlayerTrackBridge', async () => {
    const loadCalls: Array<Record<string, unknown>> = [];
    const renegotiateCalls: Array<Record<string, unknown>> = [];
    const root = Object.assign(new EventTarget(), {
      querySelector: (sel: string) =>
        sel === 'sbc-video-player'
          ? { loadMedia: async (opts: Record<string, unknown>) => { loadCalls.push(opts); } }
          : null,
    });

    const heroId = requireHeroId(selectCatalogState(selectStoreState(app.store)).hero);
    const pbInfo = {
      itemId: heroId,
      mediaSourceId: 'ms-1',
      streamUrl: 'https://jf.example/stream.mp4',
      format: 'direct',
      playMethod: 'DirectPlay',
      audioTracks: ['en', 'ja'],
      subtitleTracks: ['off', 'jpn-ass', 'pgs'],
      skipSegments: [],
      trickplayCues: [],
      adBreaks: [],
      subtitleTrackDescriptors: [
        { id: 'jpn-ass', index: 2, language: 'ja', codec: 'ass', deliveryUrl: 'https://jf.example/sub/jpn.ass' },
        { id: 'pgs', index: 3, language: 'en', codec: 'pgssub', requiresServerBurnIn: true },
      ],
    };

    const testApp: ComposerApp = {
      ...app,
      getLastPlaybackInfo: () => pbInfo,
      backend: {
        ...app.backend,
        playback: {
          ...app.backend.playback,
          resolvePlaybackInfo: async (_id, opts) => {
            renegotiateCalls.push(opts ?? {});
            return { ...pbInfo, streamUrl: 'https://jf.example/transcode.m3u8', format: 'hls' };
          },
        },
      },
    };
    testApp.playback.load({ id: heroId, title: 'Hero' }, { playbackInfo: pbInfo });

    await switchPlayerTrack(testApp, root, PLAYER_TRACK_KIND.SUBTITLE, 'jpn-ass');
    assert.equal(loadCalls[0]?.['assSubtitleUrl'], 'https://jf.example/sub/jpn.ass');
    assert.equal(testApp.playback.getState().subtitleTrack, 'jpn-ass');

    const burnInApp: ComposerApp = { ...testApp, getLastPlaybackInfo: () => ({ ...pbInfo, subtitleRequiresServerBurnIn: true }) };
    await switchPlayerTrack(burnInApp, root, PLAYER_TRACK_KIND.SUBTITLE, 'off');
    assert.equal(renegotiateCalls[0]?.['subtitleStreamIndex'], -1);
    assert.equal(burnInApp.playback.getState().subtitleTrack, 'off');

    await switchPlayerTrack(testApp, root, PLAYER_TRACK_KIND.AUDIO, '1');
    assert.equal(renegotiateCalls[1]?.['audioStreamIndex'], 1);
    assert.equal(testApp.playback.getState().audioTrack, 'ja');
  });

  it('clears _cues & _assBridge on subtitle OFF without reloading video and maps real descriptor indices', async () => {
    const loadCalls: Array<Record<string, unknown>> = [];
    const renegotiateCalls: Array<Record<string, unknown>> = [];
    let destroyed = false;
    let lastInfo: Record<string, unknown> | null = null;
    const playerEl: Record<string, unknown> = {
      _cues: [{ startSec: 0, endSec: 2, text: 'Hi' }],
      _assBridge: { destroy: () => { destroyed = true; } },
      playerState: { subtitleTrack: 'English' },
      loadMedia: async (opts: Record<string, unknown>) => { loadCalls.push(opts); },
    };
    const root = Object.assign(new EventTarget(), { querySelector: (sel: string) => (sel === 'sbc-video-player' ? playerEl : null) });

    const heroId = requireHeroId(selectCatalogState(selectStoreState(app.store)).hero);
    const pbInfo = {
      itemId: heroId, mediaSourceId: 'ms-1', streamUrl: 'https://jf.example/stream.mp4', format: 'direct', playMethod: 'DirectPlay',
      audioTracks: ['English', 'Japanese'], subtitleTracks: ['off', 'English'], skipSegments: [], trickplayCues: [], adBreaks: [],
      audioTrackDescriptors: [{ index: 1, label: 'English' }, { index: 4, label: 'Japanese' }],
      subtitleTrackDescriptors: [{ id: 'en', index: 7, label: 'English', deliveryUrl: 'https://jf.example/sub/en.vtt' }],
    };
    const testApp: ComposerApp = {
      ...app,
      getLastPlaybackInfo: () => pbInfo,
      setLastPlaybackInfo: (next) => { lastInfo = next ? { ...next } : null; },
      backend: {
        ...app.backend,
        playback: {
          ...app.backend.playback,
          resolvePlaybackInfo: async (_id, opts) => {
            renegotiateCalls.push(opts ?? {});
            return { ...pbInfo, streamUrl: 'https://jf.example/audio-4.m3u8', format: 'hls' };
          },
        },
      },
    };
    testApp.playback.load({ id: heroId, title: 'Hero' }, { playbackInfo: pbInfo });

    await switchPlayerTrack(testApp, root, PLAYER_TRACK_KIND.SUBTITLE, 'off');
    assert.deepEqual(playerEl['_cues'], []);
    assert.equal(playerEl['_assBridge'], null);
    assert.equal(destroyed, true);
    assert.equal(loadCalls.length, 0);

    await switchPlayerTrack(testApp, root, PLAYER_TRACK_KIND.AUDIO, 'Japanese');
    assert.equal(renegotiateCalls[0]?.['audioStreamIndex'], 4);
    assert.equal(lastInfo?.['streamUrl'], 'https://jf.example/audio-4.m3u8');
    assert.equal(playerEl['__loadedStreamUrl'], 'https://jf.example/audio-4.m3u8');
  });
});

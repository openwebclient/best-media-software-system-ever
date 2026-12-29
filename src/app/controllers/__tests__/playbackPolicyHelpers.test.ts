import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { createDefaultClientState, createEventBus } from '@openwebclient/core';
import type { PlaybackInfoResult } from '@openwebclient/data-types';
import { createAdBreakManager } from '@openwebclient/media-ads';
import { createMediaApp } from '#app/createMediaApp';
import { assertRecord, createTargetConfigFixture } from '#test-fixtures';
import type { ComposerState } from '#types';
import { isMatureRatingBlocked, resolveLibraryCollectionItems, startInitialAdPod } from '../playbackPolicyHelpers.ts';

function makePlaybackInfo(adBreaks: Array<Record<string, unknown>>): PlaybackInfoResult {
  return {
    itemId: 'test-item',
    streamUrl: 'https://example.com/stream.m3u8',
    format: 'hls',
    playMethod: 'DirectPlay',
    audioTracks: [],
    subtitleTracks: [],
    skipSegments: [],
    trickplayCues: [],
    adBreaks,
  };
}

describe('playbackPolicyHelpers', () => {
  it('should block mature ratings only when Kids profile is active and maturity PIN is locked', () => {
    assert.equal(isMatureRatingBlocked(true, 'TV-MA', false), true);
    assert.equal(isMatureRatingBlocked(true, 'r', false), true);
    assert.equal(isMatureRatingBlocked(true, 'NC-17', undefined), true);
    assert.equal(isMatureRatingBlocked(true, '18+', false), true);
    assert.equal(isMatureRatingBlocked(true, 'TV-MA', true), false);
    assert.equal(isMatureRatingBlocked(false, 'TV-MA', false), false);
    assert.equal(isMatureRatingBlocked(true, 'PG', false), false);
    assert.equal(isMatureRatingBlocked(true, '', false), false);
  });

  it('should start pre-roll ad pods using explicit ads or fallback single ad entry and no-op when absent', () => {
    const started: Array<Parameters<ReturnType<typeof createAdBreakManager>['startPod']>[0]> = [];
    const baseAdManager = createAdBreakManager({ eventBus: createEventBus() });
    const adManager: ReturnType<typeof createAdBreakManager> = {
      ...baseAdManager,
      startPod: (pod) => {
        started.push(pod);
        return baseAdManager.startPod(pod);
      },
    };

    startInitialAdPod(null, adManager);
    startInitialAdPod(makePlaybackInfo([]), adManager);
    startInitialAdPod(makePlaybackInfo([{ id: 'p1', durationSec: 30 }]), null);
    assert.equal(started.length, 0);

    startInitialAdPod(makePlaybackInfo([{ id: 'pod-explicit', ads: [{ id: 'a1', durationSec: 15 }, { id: 'a2', durationSec: 15 }] }]), adManager);
    startInitialAdPod(makePlaybackInfo([{ id: 'pod-fallback', durationSec: 20 }]), adManager);
    startInitialAdPod(makePlaybackInfo([{}]), adManager);

    assert.deepEqual(started[0], { id: 'pod-explicit', ads: [{ id: 'a1', durationSec: 15 }, { id: 'a2', durationSec: 15 }] });
    assert.deepEqual(started[1], { id: 'pod-fallback', ads: [{ id: 'pod-fallback', durationSec: 20 }] });
    assert.deepEqual(started[2], { id: 'pod-preroll', ads: [{ id: 'ad-1', durationSec: 15 }] });
  });

  it('should resolve live-tv or rail library collections', async () => {
    const state: ComposerState = {
      ...createDefaultClientState(),
      libraries: [],
      liveTv: { channels: [{ id: 'ch-1', title: 'Live 1' }], programs: [], timers: [] },
      adminInfo: null,
      maturityUnlocked: false,
      privacy: { doNotSell: false },
      selectedPlanId: 'free',
    };
    const items = await resolveLibraryCollectionItems(createInMemoryBackendAdapter({ flavor: 'jellyfin' }), state, { id: 'lib-livetv', name: 'Live TV', kind: 'livetv' });
    assert.equal(items[0]?.['id'], 'ch-1');
  });

  it('should block raw YouTube/RTSP without a gateway and play both via remux gateway', async () => {
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });

    const ytBlocked = assertRecord(await app.playNetworkUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'));
    assert.equal(ytBlocked['blocked'], true);
    assert.equal(ytBlocked['reason'], 'remux-gateway-required');

    const ytProxied = assertRecord(await app.playNetworkUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ', {
      streamGatewayUrl: 'http://localhost:8097/stream?url={url}',
    }));
    assert.equal(ytProxied['blocked'], false);
    assert.equal(assertRecord(ytProxied['resolved'])['strategy'], 'remux-gateway');
    assert.equal(app.playback.getState().playMethod, 'RemuxGateway');
    assert.ok(app.playback.getState().streamUrl?.startsWith('http://localhost:8097/stream?url='));

    const rawRtsp = assertRecord(await app.playNetworkUrl('rtsp://camera.local:554/live'));
    assert.equal(rawRtsp['blocked'], true);
    assert.equal(rawRtsp['reason'], 'remux-gateway-required');

    const proxiedRtsp = assertRecord(await app.playNetworkUrl('rtsp://camera.local:554/live', {
      streamGatewayUrl: 'https://gw.local/hls',
      title: 'Front Porch Camera',
    }));
    assert.equal(proxiedRtsp['blocked'], false);
    assert.equal(app.playback.getState().item?.title, 'Front Porch Camera');
    assert.ok(app.playback.getState().streamUrl?.startsWith('https://gw.local/hls?source=rtsp'));
  });

  it('should mark tuned live IPTV streams as isLive and expose streamUrl via getLastPlaybackInfo', async () => {
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });

    const liveUrl = 'https://live.example.com/hls/channel1.m3u8';
    const res = assertRecord(await app.playNetworkUrl(liveUrl, { title: 'Live News HD', isLive: true }));

    assert.equal(res['blocked'], false);
    assert.equal(app.playback.getState().isLive, true);
    assert.equal(app.playback.getState().item?.title, 'Live News HD');
    assert.equal(app.getLastPlaybackInfo()?.streamUrl, liveUrl);
    assert.equal(app.getLastPlaybackInfo()?.format, 'hls');
  });
});

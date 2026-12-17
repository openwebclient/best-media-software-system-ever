import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createMediaApp } from '../../createMediaApp.ts';
import { assertRecord, createTargetConfigFixture } from '../../__tests__/fixtures.ts';

describe('Composer playNetworkUrl action (VLC network links & YouTube)', () => {
  it('should block raw YouTube/RTSP without a gateway (zero iframe hijack) and play both natively when streamGatewayUrl is configured', async () => {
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

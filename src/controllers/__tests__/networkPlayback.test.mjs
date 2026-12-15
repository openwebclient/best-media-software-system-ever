import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createMediaApp } from '../../createMediaApp.ts';
import { createTargetConfigFixture } from '../../__tests__/fixtures.mjs';

describe('Composer playNetworkUrl action (VLC network links & YouTube)', () => {
  it('should launch YouTube embeds and proxied VLC streams into playback state and warn when raw RTSP lacks a gateway', async () => {
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });

    const yt = await app.playNetworkUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    assert.equal(yt.blocked, false);
    assert.equal(yt.resolved.strategy, 'youtube-embed');
    assert.equal(app.playback.getState().playMethod, 'YouTubeEmbed');
    assert.ok(app.playback.getState().streamUrl?.includes('youtube-nocookie.com/embed/dQw4w9WgXcQ'));

    const rawRtsp = await app.playNetworkUrl('rtsp://camera.local:554/live');
    assert.equal(rawRtsp.blocked, true);
    assert.equal(rawRtsp.reason, 'remux-gateway-required');

    const proxiedRtsp = await app.playNetworkUrl('rtsp://camera.local:554/live', {
      streamGatewayUrl: 'https://gw.local/hls',
      title: 'Front Porch Camera',
    });
    assert.equal(proxiedRtsp.blocked, false);
    assert.equal(app.playback.getState().item?.title, 'Front Porch Camera');
    assert.ok(app.playback.getState().streamUrl?.startsWith('https://gw.local/hls?source=rtsp'));
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildIvsPlaybackUrl, createLiveChannelController, formatUptimeLabel } from '../liveChannelController.ts';

describe('liveChannelController', () => {
  it('should format uptime labels and build validated KMS-signed IVS playback URLs', () => {
    assert.equal(formatUptimeLabel(null, 1000), '00:00:00');
    assert.equal(formatUptimeLabel(0, 3_661_000), '01:01:01');

    const base = 'https://abc123.us-east-1.playback.live-video.net/api/video/v1/ch.m3u8';
    assert.equal(buildIvsPlaybackUrl({ playbackUrl: base }), base);
    assert.equal(
      buildIvsPlaybackUrl({ playbackUrl: `${base}?variant=low`, signedToken: 'eyJ.sig.es256' }),
      `${base}?variant=low&token=eyJ.sig.es256`,
    );

    assert.throws(() => buildIvsPlaybackUrl({ playbackUrl: '   ' }), /playbackUrl/);
    assert.throws(() => buildIvsPlaybackUrl({ playbackUrl: 'not a url' }), /Invalid playbackUrl/);
    assert.throws(() => buildIvsPlaybackUrl({ playbackUrl: 'javascript:alert(1)' }), /Unsupported protocol/);
    assert.throws(() => buildIvsPlaybackUrl({ playbackUrl: base, signedToken: '   ' }), /Invalid signedToken/);
    assert.throws(() => buildIvsPlaybackUrl({ playbackUrl: base, signedToken: 'bad token' }), /Invalid signedToken/);
  });

  it('should track viewer counts, live-edge lag, follow/notify toggles, and raid handoff transitions', () => {
    let clock = 1_000_000;
    const seekCalls: number[] = [];

    const controller = createLiveChannelController({
      channelId: 'openclient-live',
      title: 'Live Coding Smart TV Player',
      isLive: true,
      startedAtMs: clock,
      viewerCount: 120,
      liveEdgeThresholdSec: 4,
      onSeekToLiveEdge: (sec) => seekCalls.push(sec),
      now: () => clock,
    });

    const snapshots: number[] = [];
    const unsub = controller.subscribe((s) => snapshots.push(s.viewerCount));

    clock += (1 * 3600 + 2 * 60 + 3) * 1000;
    assert.equal(controller.getState().uptimeLabel, '01:02:03');

    controller.setViewerCount(345.9);
    assert.equal(controller.getState().viewerCount, 345);
    assert.equal(snapshots.at(-1), 345);

    assert.equal(controller.toggleNotifications(), true);
    assert.equal(controller.getState().following, true);
    assert.equal(controller.toggleFollow(), false);
    assert.equal(controller.getState().notificationsEnabled, false);

    assert.equal(controller.updatePlaybackPosition(110, 122.5), 12.5);
    assert.equal(controller.computeLiveEdgeLagSec(), 12.5);
    assert.equal(controller.getState().atLiveEdge, false);

    assert.equal(controller.jumpToLiveEdge(), 122.5);
    assert.deepEqual(seekCalls, [122.5]);
    assert.equal(controller.getState().atLiveEdge, true);

    const raided = controller.triggerRaid({
      targetChannelId: 'friend-stream',
      targetTitle: 'Retro Console Night',
      targetPlaybackUrl: 'https://stream.example.com/live/friend-stream/index.m3u8',
    });
    assert.equal(raided.isLive, false);
    assert.equal(raided.uptimeLabel, '00:00:00');
    assert.equal(raided.raidTarget?.targetChannelId, 'friend-stream');
    assert.equal(raided.playbackUrl, 'https://stream.example.com/live/friend-stream/index.m3u8');

    const backLive = controller.setLiveStatus(true, clock);
    assert.equal(backLive.isLive, true);
    assert.equal(backLive.raidTarget, null);

    assert.throws(() => controller.triggerRaid('  '), /targetChannelId/);
    assert.throws(() => createLiveChannelController({ channelId: '' }), /channelId/);

    unsub();
    controller.destroy();
  });
});

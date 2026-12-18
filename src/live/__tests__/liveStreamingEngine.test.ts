import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_MAX_CHAT_MESSAGES,
  buildChatSocketUrl,
  buildIvsPlaybackUrl,
  createLiveChannelController,
  createLiveChatEngine,
  formatUptimeLabel,
  parseLiveChatServerFrame,
  type LiveChatSocketLike,
} from '../index.ts';

interface MockSocketRecord {
  readonly url: string;
  readonly sent: string[];
  readonly listeners: Map<string, Set<(event: { readonly data?: unknown }) => void>>;
  readyState: number;
  closed: boolean;
  socket: LiveChatSocketLike;
  emit(type: string, event?: { readonly data?: unknown }): void;
}

function createMockSocket(url: string, initialReadyState = 0): MockSocketRecord {
  const sent: string[] = [];
  const listeners = new Map<string, Set<(event: { readonly data?: unknown }) => void>>();

  const record: MockSocketRecord = {
    url,
    sent,
    listeners,
    readyState: initialReadyState,
    closed: false,
    emit(type: string, event: { readonly data?: unknown } = {}) {
      const set = listeners.get(type);
      if (!set) return;
      for (const fn of [...set]) fn(event);
    },
    socket: {
      get readyState() {
        return record.readyState;
      },
      send(data: string) {
        sent.push(data);
      },
      close() {
        record.closed = true;
        record.readyState = 3;
      },
      addEventListener(type, listener) {
        let set = listeners.get(type);
        if (!set) {
          set = new Set();
          listeners.set(type, set);
        }
        set.add(listener);
      },
      removeEventListener(type, listener) {
        listeners.get(type)?.delete(listener);
      },
    },
  };

  return record;
}

describe('Live Chat & Viewer Presence Engine (src/live/liveChatEngine.ts)', () => {
  it('should enforce a hard 150-message bounded ring buffer, track droppedCount, and deduplicate message IDs', () => {
    let clock = 1_000;
    const engine = createLiveChatEngine({
      channelId: 'bradley-live',
      now: () => clock,
    });

    for (let i = 1; i <= 200; i += 1) {
      clock += 10;
      engine.receiveFrame({
        type: 'chat',
        message: {
          id: `msg-${i}`,
          userId: `u-${i}`,
          username: `viewer${i}`,
          text: `hello #${i}`,
          role: 'viewer',
          timestampMs: clock,
        },
      });
    }

    // Duplicate message ID should be ignored cleanly without inflating buffer or droppedCount
    engine.receiveFrame({
      type: 'chat',
      message: { id: 'msg-200', userId: 'u-200', username: 'viewer200', text: 'dup', role: 'viewer', timestampMs: clock },
    });

    const state = engine.getState();
    assert.equal(state.messages.length, DEFAULT_MAX_CHAT_MESSAGES);
    assert.equal(state.droppedCount, 50);
    assert.equal(state.messages[0]?.id, 'msg-51');
    assert.equal(state.messages[149]?.id, 'msg-200');
    engine.destroy();
  });

  it('should throttle viewer sends under slow-mode while exempting moderators and broadcasters', () => {
    let clock = 10_000;
    const viewerEngine = createLiveChatEngine({
      channelId: 'bradley-live',
      userId: 'u-viewer',
      username: 'ViewerOne',
      slowModeSec: 5,
      now: () => clock,
    });

    const emptyRes = viewerEngine.sendMessage('   ');
    assert.equal(emptyRes.accepted, false);
    assert.equal(emptyRes.reason, 'empty');

    const first = viewerEngine.sendMessage('First!');
    assert.equal(first.accepted, true);

    clock += 2_000;
    const blocked = viewerEngine.sendMessage('Too fast');
    assert.equal(blocked.accepted, false);
    assert.equal(blocked.reason, 'slow_mode');
    assert.equal(blocked.retryAfterMs, 3_000);

    clock += 3_000;
    const allowed = viewerEngine.sendMessage('Allowed after 5s');
    assert.equal(allowed.accepted, true);

    viewerEngine.setSlowMode(0);
    assert.equal(viewerEngine.getState().slowModeSec, 0);
    assert.equal(viewerEngine.sendMessage('Instant').accepted, true);

    const modEngine = createLiveChatEngine({
      channelId: 'bradley-live',
      userId: 'u-mod',
      role: 'mod',
      slowModeSec: 10,
      now: () => clock,
    });
    assert.equal(modEngine.sendMessage('Mod 1').accepted, true);
    assert.equal(modEngine.sendMessage('Mod 2').accepted, true);

    viewerEngine.destroy();
    modEngine.destroy();
    assert.equal(viewerEngine.sendMessage('After destroy').reason, 'destroyed');
  });

  it('should support moderator deleteMessage, timeoutUser purging, and timeout expiration', () => {
    let clock = 50_000;
    const sentSockets: MockSocketRecord[] = [];
    const engine = createLiveChatEngine({
      channelId: 'raid-room',
      endpointUrl: 'ws://127.0.0.1:9000/ws',
      authToken: 'es256-jwt-token',
      userId: 'u-troll',
      username: 'Troll',
      presenceIntervalMs: 0,
      now: () => clock,
      createSocket: (url) => {
        const rec = createMockSocket(url, 1);
        sentSockets.push(rec);
        return rec.socket;
      },
    });

    engine.connect();
    assert.equal(engine.getState().connected, true);
    assert.ok(sentSockets[0]?.url.includes('channel=raid-room'));
    assert.ok(sentSockets[0]?.url.includes('token=es256-jwt-token'));

    const sent = engine.sendMessage('spam 1');
    assert.equal(sent.accepted, true);
    const id1 = sent.message?.id ?? '';
    assert.equal(engine.deleteMessage(id1), true);
    assert.equal(engine.deleteMessage('non-existent'), false);
    assert.equal(engine.getState().messages.length, 0);

    engine.sendMessage('spam 2');
    engine.timeoutUser('u-troll', 30);
    assert.equal(engine.getState().messages.length, 0);

    const blocked = engine.sendMessage('still muted');
    assert.equal(blocked.accepted, false);
    assert.equal(blocked.reason, 'timed_out');
    assert.equal(blocked.retryAfterMs, 30_000);

    clock += 31_000;
    assert.equal(engine.sendMessage('back after timeout').accepted, true);
    assert.equal(Object.keys(engine.getState().activeTimeouts).length, 0);

    engine.receiveFrame(JSON.stringify({ type: 'presence', viewerCount: 412, updatedAtMs: clock }));
    assert.equal(engine.getState().viewerCount, 412);
    assert.equal(engine.getState().lastPresenceAtMs, clock);

    engine.disconnect();
    assert.equal(engine.getState().connected, false);
    engine.destroy();
  });

  it('should leak 0 listeners and 0 open sockets across 50 connect/destroy cycles', () => {
    const records: MockSocketRecord[] = [];

    for (let i = 0; i < 50; i += 1) {
      const engine = createLiveChatEngine({
        channelId: `channel-${i}`,
        endpointUrl: 'wss://chat.example.com/ws',
        presenceIntervalMs: 5_000,
        createSocket: (url) => {
          const rec = createMockSocket(url, 0);
          records.push(rec);
          return rec.socket;
        },
      });

      const unsub = engine.subscribe(() => {});
      engine.connect();
      const rec = records[i];
      assert.ok(rec);
      rec.readyState = 1;
      rec.emit('open');
      rec.emit('message', {
        data: JSON.stringify({
          type: 'chat',
          message: { id: `m-${i}`, userId: 'u1', username: 'u1', text: 'hi', role: 'sub', timestampMs: i },
        }),
      });
      rec.emit('message', { data: JSON.stringify({ type: 'delete', messageId: `m-${i}` }) });
      rec.emit('message', { data: JSON.stringify({ type: 'timeout', userId: 'u2', durationSec: 15 }) });
      rec.emit('message', { data: 'not-valid-json' });
      rec.readyState = 3;
      rec.emit('error');

      unsub();
      engine.destroy();
    }

    let remainingListeners = 0;
    let unclosedSockets = 0;
    for (const rec of records) {
      if (!rec.closed) unclosedSockets += 1;
      for (const set of rec.listeners.values()) remainingListeners += set.size;
    }

    assert.equal(records.length, 50);
    assert.equal(remainingListeners, 0, 'Expected 0 leaked WebSocket listeners after 50 cycles');
    assert.equal(unclosedSockets, 0, 'Expected 0 unclosed WebSockets after 50 cycles');
  });

  it('should validate protocol helpers and reject empty channelId', () => {
    assert.throws(() => createLiveChatEngine({ channelId: '   ' }), /channelId/);
    assert.equal(
      buildChatSocketUrl('wss://ws.example.com/room?channel=preset', 'ignored', 'tok-1'),
      'wss://ws.example.com/room?channel=preset&token=tok-1',
    );
    assert.equal(parseLiveChatServerFrame('{bad'), null);
    assert.equal(parseLiveChatServerFrame({ type: 'error', code: 'E', message: 'fail' })?.type, 'error');
    assert.equal(parseLiveChatServerFrame('{"type":"chat","message":{"id":123}}'), null);
  });
});

describe('Live Channel Controller & Amazon IVS Adapter (src/live/liveChannelController.ts)', () => {
  it('should format uptime, manage follow/notify toggles, compute live-edge lag, jump to live, and trigger raids', () => {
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
    assert.equal(formatUptimeLabel(null, clock), '00:00:00');

    controller.setViewerCount(345.9);
    assert.equal(controller.getState().viewerCount, 345);
    assert.equal(snapshots.at(-1), 345);

    assert.equal(controller.toggleNotifications(), true);
    assert.equal(controller.getState().following, true);
    assert.equal(controller.toggleFollow(), false);
    assert.equal(controller.getState().notificationsEnabled, false);

    const lag = controller.updatePlaybackPosition(110, 122.5);
    assert.equal(lag, 12.5);
    assert.equal(controller.computeLiveEdgeLagSec(), 12.5);
    assert.equal(controller.getState().atLiveEdge, false);

    const jumpedTo = controller.jumpToLiveEdge();
    assert.equal(jumpedTo, 122.5);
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

  it('should build and validate Amazon IVS low-latency playback URLs with KMS-signed tokens', () => {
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
});

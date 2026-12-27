import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_MAX_CHAT_MESSAGES, createLiveChatEngine } from '../liveChatEngine.ts';
import type { LiveChatSocketLike } from '../types.ts';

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
      get readyState() { return record.readyState; },
      send(data: string) { sent.push(data); },
      close() { record.closed = true; record.readyState = 3; },
      addEventListener(type, listener) {
        let set = listeners.get(type);
        if (!set) { set = new Set(); listeners.set(type, set); }
        set.add(listener);
      },
      removeEventListener(type, listener) { listeners.get(type)?.delete(listener); },
    },
  };

  return record;
}

describe('liveChatEngine', () => {
  it('should enforce 150-message ring buffer, track droppedCount, and deduplicate message IDs', () => {
    let clock = 1_000;
    const engine = createLiveChatEngine({ channelId: 'bradley-live', now: () => clock });

    for (let i = 1; i <= 200; i += 1) {
      clock += 10;
      engine.receiveFrame({
        type: 'chat',
        message: { id: `msg-${i}`, userId: `u-${i}`, username: `viewer${i}`, text: `hello #${i}`, role: 'viewer', timestampMs: clock },
      });
    }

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

  it('should enforce slow mode for viewers while exempting moderators and rejecting destroyed sends', () => {
    let clock = 10_000;
    const viewerEngine = createLiveChatEngine({
      channelId: 'bradley-live',
      userId: 'u-viewer',
      username: 'ViewerOne',
      slowModeSec: 5,
      now: () => clock,
    });

    assert.equal(viewerEngine.sendMessage('   ').reason, 'empty');
    assert.equal(viewerEngine.sendMessage('First!').accepted, true);

    clock += 2_000;
    const blocked = viewerEngine.sendMessage('Too fast');
    assert.equal(blocked.reason, 'slow_mode');
    assert.equal(blocked.retryAfterMs, 3_000);

    clock += 3_000;
    assert.equal(viewerEngine.sendMessage('Allowed after 5s').accepted, true);

    viewerEngine.setSlowMode(0);
    assert.equal(viewerEngine.getState().slowModeSec, 0);
    assert.equal(viewerEngine.sendMessage('Instant').accepted, true);

    const modEngine = createLiveChatEngine({ channelId: 'bradley-live', userId: 'u-mod', role: 'mod', slowModeSec: 10, now: () => clock });
    assert.equal(modEngine.sendMessage('Mod 1').accepted, true);
    assert.equal(modEngine.sendMessage('Mod 2').accepted, true);

    viewerEngine.destroy();
    modEngine.destroy();
    assert.equal(viewerEngine.sendMessage('After destroy').reason, 'destroyed');
  });

  it('should support deleteMessage, timeoutUser purging, timeout expiry, and presence frames', () => {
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
    const id1 = sent.message?.id ?? '';
    assert.equal(engine.deleteMessage(id1), true);
    assert.equal(engine.deleteMessage('non-existent'), false);
    assert.equal(engine.getState().messages.length, 0);

    engine.sendMessage('spam 2');
    engine.timeoutUser('u-troll', 30);
    assert.equal(engine.getState().messages.length, 0);

    const blocked = engine.sendMessage('still muted');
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
    assert.throws(() => createLiveChatEngine({ channelId: '   ' }), /channelId/);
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
    assert.equal(remainingListeners, 0);
    assert.equal(unclosedSockets, 0);
  });
});

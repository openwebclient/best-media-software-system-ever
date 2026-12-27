import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildChatSocketUrl, openChatSocketSession, parseLiveChatServerFrame } from '../liveChatProtocol.ts';
import type { LiveChatSocketLike } from '../types.ts';

describe('liveChatProtocol unit tests', () => {
  it('should append channel and optional auth token to WebSocket URLs without overwriting preset channel', () => {
    assert.equal(buildChatSocketUrl('wss://chat.example.com/ws', 'ch-9', 'tok'), 'wss://chat.example.com/ws?channel=ch-9&token=tok');
    assert.equal(
      buildChatSocketUrl('wss://ws.example.com/room?channel=preset', 'ignored', 'tok-1'),
      'wss://ws.example.com/room?channel=preset&token=tok-1',
    );
  });

  it('should parse chat, delete, timeout, presence, and error frames safely', () => {
    const chat = parseLiveChatServerFrame(JSON.stringify({ type: 'chat', message: { id: 'm1', userId: 'u1', text: 'hi', role: 'mod' } }));
    assert.equal(chat?.type, 'chat');
    if (chat?.type === 'chat') assert.equal(chat.message.role, 'mod');
    assert.equal(parseLiveChatServerFrame('{broken'), null);
    assert.equal(parseLiveChatServerFrame('{"type":"chat","message":{"id":123}}'), null);
    assert.equal(parseLiveChatServerFrame({ type: 'error', code: 'E', message: 'fail' })?.type, 'error');
    assert.equal(parseLiveChatServerFrame(JSON.stringify({ type: 'presence', viewerCount: 12.9 }))?.type, 'presence');
  });

  it('should attach socket listeners and close cleanly', () => {
    const sent: string[] = [];
    const listeners = new Map<string, (e: { data?: unknown }) => void>();
    const sock: LiveChatSocketLike = {
      readyState: 1,
      send: (d) => { sent.push(d); },
      close: () => {},
      addEventListener: (ev, fn) => { listeners.set(ev, fn); },
      removeEventListener: (ev) => { listeners.delete(ev); },
    };

    const session = openChatSocketSession({
      url: 'wss://chat.example.com',
      channelId: 'ch-1',
      userId: 'u-1',
      presenceIntervalMs: 0,
      createSocket: () => sock,
      now: () => 100,
      onOpen: () => {},
      onClose: () => {},
      onMessage: () => {},
    });
    assert.equal(session.isOpen(), true);
    session.send({ type: 'ping' });
    assert.equal(sent.length, 1);
    session.close();
    assert.equal(session.isOpen(), false);
  });
});

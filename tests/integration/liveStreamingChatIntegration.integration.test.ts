import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import type { Duplex } from 'node:stream';
import { after, before, describe, it } from 'node:test';
import {
  buildIvsPlaybackUrl,
  createLiveChannelController,
  createLiveChatEngine,
} from "#live";

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function encodeWsTextFrame(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8');
  if (payload.length < 126) {
    return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  }
  const header = Buffer.alloc(4);
  header[0] = 0x81;
  header[1] = 126;
  header.writeUInt16BE(payload.length, 2);
  return Buffer.concat([header, payload]);
}

function decodeWsClientFrames(buf: Buffer): { frames: string[]; closed: boolean } {
  const frames: string[] = [];
  let closed = false;
  let offset = 0;

  while (offset + 2 <= buf.length) {
    const first = buf[offset] ?? 0;
    const second = buf[offset + 1] ?? 0;
    const opcode = first & 0x0f;
    const masked = (second & 0x80) !== 0;
    let len = second & 0x7f;
    offset += 2;

    if (len === 126) {
      if (offset + 2 > buf.length) break;
      len = buf.readUInt16BE(offset);
      offset += 2;
    }

    if (opcode === 0x08) {
      closed = true;
      break;
    }

    let maskKey: Buffer | null = null;
    if (masked) {
      if (offset + 4 > buf.length) break;
      maskKey = buf.subarray(offset, offset + 4);
      offset += 4;
    }

    if (offset + len > buf.length) break;
    const data = Buffer.from(buf.subarray(offset, offset + len));
    offset += len;

    if (maskKey) {
      for (let i = 0; i < data.length; i += 1) {
        data[i] = (data[i] ?? 0) ^ (maskKey[i % 4] ?? 0);
      }
    }

    if (opcode === 0x01) frames.push(data.toString('utf8'));
  }

  return { frames, closed };
}

interface WireServerHandle {
  httpBaseUrl: string;
  wsBaseUrl: string;
  close(): Promise<void>;
}

async function startLocalLivestreamWireServer(): Promise<WireServerHandle> {
  const clients = new Set<Duplex>();
  const lastSendByUser = new Map<string, number>();
  const serverSlowModeMs = 2_000;

  const broadcast = (payload: Record<string, unknown>): void => {
    const frame = encodeWsTextFrame(JSON.stringify(payload));
    for (const sock of clients) {
      if (!sock.destroyed) sock.write(frame);
    }
  };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    res.setHeader('Access-Control-Allow-Origin', '*');

    if (req.method === 'GET' && url.pathname.endsWith('/index.m3u8')) {
      const playlist = [
        '#EXTM3U',
        '#EXT-X-VERSION:9',
        '#EXT-X-TARGETDURATION:1',
        '#EXT-X-PART-INF:PART-TARGET=0.200000',
        '#EXT-X-SERVER-CONTROL:CAN-BLOCK-RELOAD=YES,PART-HOLD-BACK=0.600',
        '#EXT-X-MEDIA-SEQUENCE:100',
        '#EXT-X-PART:DURATION=0.200000,URI="part100-0.m4s",INDEPENDENT=YES',
        '#EXT-X-PART:DURATION=0.200000,URI="part100-1.m4s"',
        '#EXTINF:1.000000,',
        'seg100.m4s',
      ].join('\n');
      res.writeHead(200, { 'content-type': 'application/vnd.apple.mpegurl' });
      res.end(playlist);
      return;
    }

    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'not_found' }));
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    if (typeof key !== 'string') {
      socket.destroy();
      return;
    }

    const accept = crypto.createHash('sha1').update(`${key}${WS_GUID}`).digest('base64');
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );

    clients.add(socket);
    broadcast({ type: 'presence', viewerCount: clients.size, updatedAtMs: Date.now() });

    socket.on('data', (chunk: Buffer) => {
      const { frames, closed } = decodeWsClientFrames(chunk);
      if (closed) {
        clients.delete(socket);
        socket.end();
        broadcast({ type: 'presence', viewerCount: clients.size, updatedAtMs: Date.now() });
        return;
      }

      for (const raw of frames) {
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== 'object' || parsed === null) continue;
        const msg = parsed as Record<string, unknown>;

        if (msg['type'] === 'chat' && typeof msg['message'] === 'object' && msg['message'] !== null) {
          const chatMsg = msg['message'] as Record<string, unknown>;
          const uid = typeof chatMsg['userId'] === 'string' ? chatMsg['userId'] : 'anon';
          const role = typeof chatMsg['role'] === 'string' ? chatMsg['role'] : 'viewer';
          const nowMs = Date.now();
          const prev = lastSendByUser.get(uid) ?? 0;

          if (role === 'viewer' && nowMs - prev < serverSlowModeMs) {
            socket.write(encodeWsTextFrame(JSON.stringify({ type: 'error', code: 'SLOW_MODE', message: 'Slow mode active' })));
            continue;
          }

          lastSendByUser.set(uid, nowMs);
          broadcast({ type: 'chat', message: chatMsg });
        } else if (msg['type'] === 'delete' && typeof msg['messageId'] === 'string') {
          broadcast({ type: 'delete', messageId: msg['messageId'] });
        } else if (msg['type'] === 'heartbeat') {
          broadcast({ type: 'presence', viewerCount: clients.size, updatedAtMs: Date.now() });
        }
      }
    });

    socket.on('close', () => {
      clients.delete(socket);
      broadcast({ type: 'presence', viewerCount: clients.size, updatedAtMs: Date.now() });
    });
  });

  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', () => resolve()); });
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Expected TCP address for livestream wire server');

  return {
    httpBaseUrl: `http://127.0.0.1:${addr.port}`,
    wsBaseUrl: `ws://127.0.0.1:${addr.port}/ws`,
    close: async () => {
      for (const sock of clients) sock.destroy();
      clients.clear();
      await new Promise<void>((resolve) => { server.close(() => resolve()); });
    },
  };
}

async function waitFor(predicate: () => boolean, timeoutMs = 3_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error('Timed out waiting for live wire condition');
}

describe('Live Streaming LL-HLS & Real-Time WebSocket Chat Wire Integration (Dual-Mode / LIVESTREAM_LIVE_URL)', () => {
  let handle: WireServerHandle | null = null;
  const liveOverrideUrl = process.env['LIVESTREAM_LIVE_URL'] || '';

  before(async () => {
    if (!liveOverrideUrl) {
      handle = await startLocalLivestreamWireServer();
    }
  });

  after(async () => {
    if (handle) await handle.close();
  });

  it('should fetch an LL-HLS manifest containing EXT-X-PART cues and CORS header over real HTTP', async () => {
    const manifestUrl = liveOverrideUrl || buildIvsPlaybackUrl({
      playbackUrl: `${handle?.httpBaseUrl}/live/bradley/index.m3u8`,
      signedToken: 'es256-live-wire-token',
    });

    const res = await fetch(manifestUrl);
    assert.equal(res.status, 200);
    const body = await res.text();
    assert.ok(body.includes('#EXTM3U'), 'Expected valid HLS playlist header');

    if (!liveOverrideUrl) {
      assert.equal(res.headers.get('access-control-allow-origin'), '*');
      assert.ok(body.includes('#EXT-X-PART:'), 'Expected LL-HLS partial segment tags');
    }
  });

  it('should broadcast real-time WebSocket chat, enforce slow-mode, propagate mod deletes, and tick viewer presence', async () => {
    if (liveOverrideUrl || !handle) return;

    const channel = createLiveChannelController({ channelId: 'bradley', isLive: true });
    const viewer = createLiveChatEngine({
      channelId: 'bradley',
      endpointUrl: handle.wsBaseUrl,
      authToken: 'viewer-es256-jwt',
      userId: 'u-viewer-1',
      username: 'Alice',
      role: 'viewer',
      slowModeSec: 2,
      presenceIntervalMs: 120,
    });
    const mod = createLiveChatEngine({
      channelId: 'bradley',
      endpointUrl: handle.wsBaseUrl,
      authToken: 'mod-es256-jwt',
      userId: 'u-mod-1',
      username: 'ModBob',
      role: 'mod',
      presenceIntervalMs: 0,
    });

    try {
      viewer.connect();
      mod.connect();

      await waitFor(() => viewer.getState().connected && mod.getState().connected);
      await waitFor(() => viewer.getState().viewerCount === 2 && mod.getState().viewerCount === 2);

      channel.setViewerCount(viewer.getState().viewerCount);
      assert.equal(channel.getState().viewerCount, 2);

      const first = viewer.sendMessage('Hello live stream!');
      assert.equal(first.accepted, true);
      const msgId = first.message?.id ?? '';

      const throttled = viewer.sendMessage('Immediate spam');
      assert.equal(throttled.accepted, false);
      assert.equal(throttled.reason, 'slow_mode');

      // Bypass client slow-mode to verify server-side slow-mode rejects rapid bursts without broadcasting
      viewer.setSlowMode(0);
      const bypassBurst = viewer.sendMessage('Server slow-mode probe');
      assert.equal(bypassBurst.accepted, true);

      await waitFor(() => mod.getState().messages.some((m) => m.id === msgId));
      assert.equal(mod.getState().messages[0]?.text, 'Hello live stream!');
      assert.equal(
        mod.getState().messages.some((m) => m.text === 'Server slow-mode probe'),
        false,
        'Server slow-mode must not broadcast rapid viewer bursts',
      );

      assert.equal(mod.deleteMessage(msgId), true);
      await waitFor(() => !viewer.getState().messages.some((m) => m.id === msgId));

      const prevPresenceTs = viewer.getState().lastPresenceAtMs;
      await waitFor(() => viewer.getState().lastPresenceAtMs > prevPresenceTs);

      mod.disconnect();
      await waitFor(() => viewer.getState().viewerCount === 1);
    } finally {
      viewer.destroy();
      mod.destroy();
      channel.destroy();
    }
  });
});

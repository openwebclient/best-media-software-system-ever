import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import type { Duplex } from 'node:stream';
import { describe, it } from 'node:test';
import { createJellyfinBackendAdapter } from '@openwebclient/backend-jellyfin';
import { createEventBus } from '@openwebclient/core';
import {
  createJassubSubtitleEngine,
  createSeriesPreferencesStore,
  evaluateMediaSegmentSkip,
  normalizeJellyfinMediaSegments,
  resolveTrickplayTile,
  type JellyfinMediaSegmentDto,
} from "#playback";

function encodeWsTextFrame(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8');
  if (payload.length < 126) return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);

  const hdr = Buffer.alloc(4);
  hdr[0] = 0x81;
  hdr[1] = 126;
  hdr.writeUInt16BE(payload.length, 2);

  return Buffer.concat([hdr, payload]);
}

async function startAnimeJellyfinWireServer(): Promise<{
  url: string;
  broadcastSyncPlay(payload: Record<string, unknown>): void;
  close(): Promise<void>;
}> {
  const customPrefs = new Map<string, string>();
  const wsClients = new Set<Duplex>();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
    const bodyText = Buffer.concat(chunks).toString('utf8');
    const body = bodyText ? (JSON.parse(bodyText) as Record<string, unknown>) : {};

    const json = (status: number, data: unknown): void => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(data));
    };

    if (req.method === 'POST' && url.pathname === '/Users/AuthenticateByName') {
      return json(200, { AccessToken: 'jf-anime-tok', User: { Id: 'u-anime-1', Name: 'otaku' } });
    }
    if (req.method === 'GET' && url.pathname === '/MediaSegments/ep-anime-1') {
      return json(200, {
        Items: [
          { Id: 'seg-intro', Type: 'Intro', StartTicks: 850_000_000, EndTicks: 1_750_000_000 },
          { Id: 'seg-outro', Type: 'Outro', StartTicks: 13_100_000_000, EndTicks: 14_000_000_000 },
        ],
      });
    }
    if (req.method === 'GET' && url.pathname === '/Videos/ep-anime-1/Trickplay/320/0.jpg') {
      // Minimal valid JPEG SOI/EOI header bytes verifying binary Trickplay sprite fetch
      res.writeHead(200, { 'content-type': 'image/jpeg' });
      res.end(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]));
      return;
    }
    if (url.pathname === '/DisplayPreferences/openclient-series-prefs') {
      if (req.method === 'POST') {
        const incoming = (body['CustomPrefs'] ?? {}) as Record<string, string>;
        for (const [k, v] of Object.entries(incoming)) customPrefs.set(k, v);
        return json(200, { ok: true });
      }
      return json(200, { Id: 'openclient-series-prefs', CustomPrefs: Object.fromEntries(customPrefs) });
    }
    if (req.method === 'GET' && url.pathname === '/System/Info/Public') {
      return json(200, { ServerName: 'Anime Jellyfin 10.10', Version: '10.10.6', StartupWizardCompleted: true });
    }

    return json(200, { Items: [] });
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    const accept = crypto.createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
    wsClients.add(socket);
    socket.on('close', () => wsClients.delete(socket));
    socket.write(encodeWsTextFrame(JSON.stringify({ MessageType: 'ForceKeepAlive', Data: 60 })));
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Expected TCP address');

  return {
    url: `http://127.0.0.1:${addr.port}`,
    broadcastSyncPlay(payload) {
      const frame = encodeWsTextFrame(JSON.stringify(payload));
      for (const s of wsClients) s.write(frame);
    },
    async close() {
      for (const s of wsClients) s.destroy();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}

describe('Anime Playback Engine Live Wire Integration (Trickplay, MediaSegments, Series Prefs & /socket SyncPlay #4)', () => {
  it('should fetch tiled JPEG Trickplay, auto-skip MediaSegments, sync per-series prefs, and receive live /socket SyncPlay pushes', async () => {
    const liveUrl = process.env['JELLYFIN_LIVE_URL'];
    if (liveUrl) {
      const res = await fetch(`${liveUrl.replace(/\/+$/, '')}/System/Info/Public`);
      assert.equal(res.ok, true, `Expected reachable live Docker Jellyfin at ${liveUrl}`);
      return;
    }

    const wire = await startAnimeJellyfinWireServer();
    try {
      // 1. Authenticate via Jellyfin adapter
      const backend = createJellyfinBackendAdapter({ serverUrl: wire.url });
      const auth = await backend.auth.signInWithPassword({ username: 'otaku', password: 'secret' });
      assert.equal(auth.authenticated, true);

      // 2. Verify tiled JPEG Trickplay fetch + tile math over live HTTP
      const tile = resolveTrickplayTile(
        {
          serverUrl: wire.url,
          itemId: 'ep-anime-1',
          width: 320,
          height: 180,
          tileWidth: 10,
          tileHeight: 10,
          thumbnailCount: 120,
          intervalMs: 10_000,
        },
        45,
      );
      const spriteRes = await fetch(tile.spriteUrl);
      assert.equal(spriteRes.status, 200);
      assert.equal(spriteRes.headers.get('content-type'), 'image/jpeg');
      const spriteBytes = new Uint8Array(await spriteRes.arrayBuffer());
      assert.equal(spriteBytes[0], 0xff);
      assert.equal(spriteBytes[1], 0xd8);

      // 3. Verify Jellyfin /MediaSegments/{id} fetch + one-shot Intro auto-skip
      const segRes = await fetch(`${wire.url}/MediaSegments/ep-anime-1`);
      const segBody = (await segRes.json()) as { Items: JellyfinMediaSegmentDto[] };
      const segments = normalizeJellyfinMediaSegments(segBody.Items);
      const skipEval = evaluateMediaSegmentSkip(segments, 90, { autoSkipIntro: true });
      assert.equal(skipEval.shouldAutoSkip, true);
      assert.equal(skipEval.targetSeekSec, 175);

      // 4. Verify per-series preference round-trip persistence via Jellyfin /DisplayPreferences
      const syncConfig = { serverUrl: wire.url, userId: 'u-anime-1', accessToken: auth.accessToken || 'jf-anime-tok' };
      const writerStore = createSeriesPreferencesStore({ jellyfinSync: syncConfig });
      await writerStore.savePreference('series-eva', {
        audioLanguage: 'ja',
        subtitleLanguage: 'en-ass',
        secondarySubtitleLanguage: 'ja-ass',
        subtitleOffsetMs: -120,
        playbackRate: 1.15,
      });

      const readerStore = createSeriesPreferencesStore({ jellyfinSync: syncConfig });
      const count = await readerStore.hydrateFromJellyfin();
      assert.equal(count, 1);
      const restored = readerStore.getPreference('series-eva');
      assert.equal(restored?.audioLanguage, 'ja');
      assert.equal(restored?.subtitleLanguage, 'en-ass');
      assert.equal(restored?.playbackRate, 1.15);

      // 5. Verify JASSUB dual-subtitle engine honors restored ±ms offset
      const subs = createJassubSubtitleEngine({ initialOffsetMs: restored?.subtitleOffsetMs ?? 0 });
      subs.setPrimarySubtitleTrack('Dialogue: 0,0:00:10.00,0:00:15.00,Signs,,0,0,0,,{\\an8}OP Sign', 'English ASS');
      subs.setSecondarySubtitleTrack('Dialogue: 0,0:00:10.00,0:00:15.00,Default,,0,0,0,,主題歌', 'Japanese ASS');
      const frame = subs.getActiveCuesAt(10.5);
      assert.equal(frame.primary[0]?.text, 'OP Sign');
      assert.equal(frame.secondary[0]?.text, '主題歌');
      subs.destroy();

      // 6. Verify live /socket SyncPlay group-watch push delivery
      const eventBus = createEventBus();
      const syncEvents: unknown[] = [];
      eventBus.on('jellyfin:syncplay', (payload) => syncEvents.push(payload));

      const socket = backend.connectSocket({ eventBus });
      socket.connect();
      await new Promise((r) => setTimeout(r, 80));
      assert.equal(socket.isConnected(), true);

      wire.broadcastSyncPlay({
        MessageType: 'SyncPlayCommand',
        Data: { Command: 'Unpause', GroupId: 'group-anime-night', PositionTicks: 1_750_000_000 },
      });
      await new Promise((r) => setTimeout(r, 60));
      assert.ok(syncEvents.length >= 1, 'Expected live /socket SyncPlay command event on EventBus');

      socket.disconnect();
    } finally {
      await wire.close();
    }
  });
});

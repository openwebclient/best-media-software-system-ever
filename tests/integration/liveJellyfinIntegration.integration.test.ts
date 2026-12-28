import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import type { Duplex } from 'node:stream';
import { describe, it } from 'node:test';
import { createServerRegistry } from '@openwebclient/backend-contract';
import { createJellyfinBackendAdapter } from '@openwebclient/backend-jellyfin';
import { createTargetConfigFixture } from "#test-fixtures";
import { createMediaApp } from "#app/createMediaApp";
import { selectCatalogState } from "#selectors";
import { bindViewEvents } from "#app/controllers/bindViewEvents";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function encodeWsTextFrame(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8');
  if (payload.length < 126) return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  const hdr = Buffer.alloc(4);
  hdr[0] = 0x81;
  hdr[1] = 126;
  hdr.writeUInt16BE(payload.length, 2);
  return Buffer.concat([hdr, payload]);
}

function decodeMaskedClientFrames(buf: Buffer): string[] {
  const msgs: string[] = [];
  let offset = 0;
  while (offset + 2 <= buf.length) {
    const secondByte = buf[offset + 1] ?? 0;
    const masked = (secondByte & 0x80) !== 0;
    let len = secondByte & 0x7f;
    offset += 2;
    if (len === 126) { len = buf.readUInt16BE(offset); offset += 2; }
    const mask = masked ? buf.subarray(offset, offset + 4) : null;
    if (masked) offset += 4;
    if (offset + len > buf.length) break;
    const raw = Buffer.from(buf.subarray(offset, offset + len));
    if (mask) {
      for (let i = 0; i < raw.length; i += 1) {
        raw[i] = (raw[i] ?? 0) ^ (mask[i % 4] ?? 0);
      }
    }
    offset += len;
    msgs.push(raw.toString('utf8'));
  }
  return msgs;
}

interface JellyfinWireLog {
  authHeaders: string[];
  progressReports: Array<Record<string, unknown>>;
  metadataPatches: Array<Record<string, unknown>>;
  tasksStarted: string[];
  wizardCompleted: boolean;
  wsClientFrames: Array<Record<string, unknown>>;
}

interface JellyfinWireServerHandle {
  url: string;
  log: JellyfinWireLog;
  pushWs(msg: Record<string, unknown>): void;
  close(): Promise<void>;
}

/**
 * Starts a local HTTP + RFC 6455 WebSocket Jellyfin 10.10 wire-protocol server
 * so CI verifies live REST + `/socket` persistence without requiring Docker.
 */
async function startLocalJellyfinWireServer(): Promise<JellyfinWireServerHandle> {
  const log: JellyfinWireLog = {
    authHeaders: [],
    progressReports: [],
    metadataPatches: [],
    tasksStarted: [],
    wizardCompleted: false,
    wsClientFrames: [],
  };
  const wsSockets = new Set<Duplex>();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const auth = req.headers.authorization || '';
    if (auth) log.authHeaders.push(auth);
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
    const bodyText = Buffer.concat(chunks).toString('utf8');
    const parsed: unknown = bodyText ? JSON.parse(bodyText) : {};
    const body: Record<string, unknown> = isRecord(parsed) ? parsed : {};

    const json = (status: number, data: unknown): void => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(data));
    };

    if (req.method === 'GET' && url.pathname === '/System/Info/Public') {
      return json(200, { ServerName: 'OpenClient Jellyfin Dev', Version: '10.10.3', StartupWizardCompleted: true });
    }
    if (req.method === 'GET' && url.pathname === '/System/Info') {
      return json(200, { ServerName: 'OpenClient Jellyfin Dev', Version: '10.10.3', OperatingSystem: 'Linux' });
    }
    if (req.method === 'POST' && url.pathname === '/Users/AuthenticateByName') {
      return json(200, { AccessToken: 'jf-live-token-99', User: { Id: 'user-jf-1', Name: body['Username'] || 'admin' } });
    }
    if (req.method === 'GET' && url.pathname === '/Users/user-jf-1/Views') {
      return json(200, { Items: [{ Id: 'lib-movies', Name: 'Movies', CollectionType: 'movies' }] });
    }
    if (req.method === 'GET' && url.pathname === '/Users/user-jf-1/Items/Latest') {
      return json(200, [
        { Id: 'jf-item-1', Name: 'Solaris Live', Type: 'Movie', Overview: 'Live Jellyfin item', RunTimeTicks: 36_000_000_000 },
      ]);
    }
    if (req.method === 'GET' && url.pathname === '/Users/user-jf-1/Items') {
      return json(200, {
        Items: [{ Id: 'jf-item-1', Name: 'Solaris Live', Type: 'Movie', Overview: 'Live Jellyfin item', RunTimeTicks: 36_000_000_000 }],
      });
    }
    if (req.method === 'GET' && url.pathname === '/Users/user-jf-1/Items/jf-item-1') {
      return json(200, { Id: 'jf-item-1', Name: 'Solaris Live', Type: 'Movie', Overview: 'Live Jellyfin item' });
    }
    if (req.method === 'POST' && url.pathname === '/Items/jf-item-1/PlaybackInfo') {
      return json(200, {
        PlaySessionId: 'play-sess-77',
        MediaSources: [{ Id: 'jf-item-1', SupportsDirectPlay: true, Container: 'mp4', Path: '/media/solaris.mp4' }],
      });
    }
    if (req.method === 'POST' && url.pathname === '/Sessions/Playing/Progress') {
      log.progressReports.push(body);
      return json(200, { ok: true });
    }
    if (req.method === 'POST' && url.pathname === '/Sessions/Playing/Stopped') {
      return json(200, { ok: true });
    }
    if (req.method === 'POST' && url.pathname.startsWith('/ScheduledTasks/Running/')) {
      const taskId = url.pathname.split('/').pop();
      if (taskId) log.tasksStarted.push(taskId);
      return json(200, { started: true });
    }
    if (req.method === 'POST' && url.pathname === '/Items/jf-item-1') {
      log.metadataPatches.push(body);
      return json(200, { updated: true });
    }
    if (req.method === 'POST' && url.pathname === '/Startup/Configuration') return json(200, { saved: true });
    if (req.method === 'POST' && url.pathname === '/Startup/Complete') {
      log.wizardCompleted = true;
      return json(200, { completed: true });
    }
    if (req.method === 'GET' && (url.pathname === '/Users' || url.pathname === '/LiveTv/Channels' || url.pathname === '/LiveTv/Programs' || url.pathname === '/LiveTv/Timers' || url.pathname === '/SyncPlay/List' || url.pathname === '/Sessions')) {
      return json(200, url.pathname === '/Users' || url.pathname === '/SyncPlay/List' || url.pathname === '/Sessions' ? [] : { Items: [] });
    }
    return json(200, { Items: [] });
  });

  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key'];
    const accept = crypto.createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    socket.write(
      `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`,
    );
    wsSockets.add(socket);
    socket.on('data', (chunk) => {
      for (const frame of decodeMaskedClientFrames(chunk)) {
        if (frame.startsWith('{')) {
          const parsedFrame: unknown = JSON.parse(frame);
          if (isRecord(parsedFrame)) log.wsClientFrames.push(parsedFrame);
        }
      }
    });
    socket.on('close', () => wsSockets.delete(socket));
    // Immediately send Jellyfin ForceKeepAlive handshake
    socket.write(encodeWsTextFrame(JSON.stringify({ MessageType: 'ForceKeepAlive', Data: 60 })));
  });

  await new Promise<void>((r) => { server.listen(0, '127.0.0.1', () => r()); });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Expected TCP address from local Jellyfin wire server');
  }
  const { port } = address;
  return {
    url: `http://127.0.0.1:${port}`,
    log,
    pushWs(msg: Record<string, unknown>) {
      const frame = encodeWsTextFrame(JSON.stringify(msg));
      for (const s of wsSockets) s.write(frame);
    },
    async close() {
      for (const s of wsSockets) s.destroy();
      await new Promise<void>((r) => { server.close(() => r()); });
    },
  };
}

describe('Live End-to-End Jellyfin Server REST + /socket WebSocket Integration', () => {
  it('runs real HTTP discovery, MediaBrowser auth, playback persistence, admin/metadata/wizard REST & live /socket pushes', async () => {
    const externalUrl = process.env['JELLYFIN_LIVE_URL'];
    if (externalUrl) {
      // Live Docker or AWS CloudFront Jellyfin integration path
      const registry = createServerRegistry();
      const ping = await registry.pingServer(externalUrl);
      assert.equal(ping.ok, true, `Expected reachable Jellyfin server at ${externalUrl}`);
      assert.ok(ping.version, 'Expected Jellyfin server version from /System/Info/Public');

      const liveUser = process.env['JELLYFIN_LIVE_USER'];
      const livePass = process.env['JELLYFIN_LIVE_PASS'];
      if (liveUser && livePass !== undefined) {
        const liveBackend = createJellyfinBackendAdapter({ serverUrl: externalUrl });
        const auth = await liveBackend.auth.signInWithPassword({ username: liveUser, password: livePass });
        assert.equal(auth.authenticated, true, 'Expected live MediaBrowser authentication to succeed');

        const libraries = await liveBackend.catalog.getLibraries();
        assert.ok(Array.isArray(libraries), 'Expected Jellyfin libraries array');

        const liveApp = createMediaApp({
          targetConfig: createTargetConfigFixture(),
          backend: liveBackend,
          runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
        });
        const liveHandle = await liveApp.boot();
        const firstItem = selectCatalogState(liveApp.store.getState()).hero;
        if (firstItem && typeof firstItem['id'] === 'string' && firstItem['id']) {
          const playInfo = await liveApp.playItem(firstItem['id']);
          assert.ok(isRecord(playInfo) && playInfo['playMethod'], 'Expected PlaybackInfo playMethod from live Jellyfin');
        }

        const liveSocket = liveBackend.connectSocket({ eventBus: liveApp.eventBus });
        liveSocket.connect();
        await new Promise((r) => setTimeout(r, 300));
        assert.equal(liveSocket.isConnected(), true, 'Expected live /socket WebSocket connection');
        liveSocket.disconnect();
        liveHandle.stop();
      }
      return;
    }

    const wire = await startLocalJellyfinWireServer();
    try {
      const registry = createServerRegistry();
      const ping = await registry.pingServer(wire.url);
      assert.equal(ping.ok, true);
      assert.equal(ping.serverName, 'OpenClient Jellyfin Dev');
      assert.equal(ping.version, '10.10.3');

      const backend = createJellyfinBackendAdapter({ serverUrl: wire.url });
      const authRes = await backend.auth.signInWithPassword({ username: 'brad', password: 'secret' });
      assert.equal(authRes.authenticated, true);
      assert.ok(wire.log.authHeaders.some((h) => h.startsWith('MediaBrowser Client="OpenClient Media"')));

      const app = createMediaApp({
        targetConfig: createTargetConfigFixture(),
        backend,
        runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
      });
      const handle = await app.boot();
      const stateAfterBoot = app.store.getState();
      assert.equal(stateAfterBoot.libraries[0]?.name, 'Movies');
      assert.equal(selectCatalogState(stateAfterBoot).hero?.['title'], 'Solaris Live');

      // PlaybackInfo + progress persistence over live HTTP
      const playInfo = await app.playItem('jf-item-1');
      assert.ok(isRecord(playInfo));
      assert.equal(playInfo['playMethod'], 'DirectPlay');
      await backend.playback.reportProgress({ itemId: 'jf-item-1', positionSec: 95, state: 'playing' });
      assert.ok(wire.log.progressReports.length >= 1);
      assert.ok(wire.log.progressReports.some((r) => r['PositionTicks'] === 950_000_000));

      // Live RFC 6455 WebSocket /socket handshake + ForceKeepAlive -> KeepAlive + server-pushed Playstate & LibraryChanged
      const socket = backend.connectSocket({ eventBus: app.eventBus });
      socket.connect();
      await new Promise((r) => setTimeout(r, 80));
      assert.equal(socket.isConnected(), true);
      assert.ok(wire.log.wsClientFrames.some((f) => f['MessageType'] === 'KeepAlive'));

      wire.pushWs({ MessageType: 'Playstate', Data: { Command: 'Pause' } });
      wire.pushWs({ MessageType: 'LibraryChanged', Data: { ItemsAdded: ['jf-item-2'] } });
      await new Promise((r) => setTimeout(r, 60));
      assert.equal(app.playback.getState().status, 'paused');
      const stateAfterPush = app.store.getState();
      assert.ok(
        stateAfterPush.notifications.some(
          (n) => typeof n['message'] === 'string' && n['message'].includes('Library updated'),
        ),
      );

      // Real REST mutations via bindViewEvents (Admin Task, Metadata Save, Setup Wizard)
      const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
      const mockRoot: EventTarget & { dispatch(t: string, detail: unknown): Promise<void> } = {
        addEventListener(t: string, fn: EventListenerOrEventListenerObject | null) {
          if (!fn) return;
          let set = listeners.get(t);
          if (!set) {
            set = new Set();
            listeners.set(t, set);
          }
          set.add(fn);
        },
        removeEventListener(t: string, fn: EventListenerOrEventListenerObject | null) {
          if (!fn) return;
          listeners.get(t)?.delete(fn);
        },
        dispatchEvent(): boolean {
          return true;
        },
        async dispatch(t: string, detail: unknown) {
          const ev = new CustomEvent(t, { detail });
          for (const fn of listeners.get(t) ?? []) {
            if (typeof fn === 'function') {
              await fn(ev);
            } else {
              await fn.handleEvent(ev);
            }
          }
        },
      };
      const unbind = bindViewEvents(app, mockRoot, () => {});
      await mockRoot.dispatch('sbc-admin-console-action', { action: 'run-task', id: 'scan-lib' });
      await mockRoot.dispatch('sbc-metadata-action', { action: 'save', id: 'jf-item-1', title: 'Solaris 4K', overview: 'Remastered' });
      await mockRoot.dispatch('sbc-wizard-complete', { locale: 'en-US' });
      await new Promise((r) => setTimeout(r, 60));

      assert.deepEqual(wire.log.tasksStarted, ['scan-lib']);
      assert.equal(wire.log.metadataPatches[0]?.['Name'], 'Solaris 4K');
      assert.equal(wire.log.wizardCompleted, true);

      unbind();
      socket.disconnect();
      handle.stop();
    } finally {
      await wire.close();
    }
  });
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createStreamingOttBackendAdapter } from 'shared-browser-client-components';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SIBLING_SECURITY_PLANE = path.resolve(__dirname, '../../openclient-security-plane/dist/src/index.js');

interface OttServerHandle {
  baseUrl: string;
  close(): Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

async function startStandaloneOttFallback(): Promise<OttServerHandle> {
  const watchlist = new Set<string>();
  const history = new Set<string>();
  const item = {
    id: 'ott-anime-02',
    title: 'Starlight Chronicles Ep. 1',
    type: 'episode',
    description: 'Standalone CI OTT fixture',
  };

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
    const parsed: unknown = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {};
    const body: Record<string, unknown> = isRecord(parsed) ? parsed : {};
    const send = (code: number, data: unknown): void => {
      res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(data));
    };

    if (req.method === 'POST' && url.pathname === '/auth/v1/token') {
      return send(200, { access_token: 'ott-ci-tok', refresh_token: 'ott-rt-ci', account_id: 'acct-ci', subscription_tier: 'premium' });
    }
    if (req.headers.authorization !== 'Bearer ott-ci-tok') return send(401, { error: 'unauthorized' });
    if (req.method === 'GET' && url.pathname === '/accounts/v1/me/multiprofiles') return send(200, { profiles: [{ id: 'prof-main', name: 'Primary' }] });
    if (req.method === 'POST' && url.pathname.endsWith('/activate')) return send(200, { activeProfileId: 'prof-main' });
    if (req.method === 'GET' && url.pathname === '/content/v2/discover/home_feed') return send(200, { hero: item, continue_watching: history.size ? [item] : [], next_up: [], rails: [{ id: 'featured', title: 'Featured', items: [item] }] });
    if (req.method === 'POST' && url.pathname === '/content/v2/discover/watchlist') {
      if (typeof body.content_id === 'string') watchlist.add(body.content_id);
      return send(200, { saved: true });
    }
    if (req.method === 'GET' && url.pathname === '/content/v2/discover/watchlist') return send(200, { items: watchlist.size ? [item] : [], total: watchlist.size });
    if (req.method === 'GET' && url.pathname === '/playback/v2/ott-anime-02/play') return send(200, { url: 'https://media.local/hls/ott-anime-02/master.m3u8', format: 'hls', token: 'play-tok', audio_tracks: ['ja-JP'], subtitle_tracks: ['off', 'en-US'], skip_segments: [{ label: 'Skip Intro', startSec: 82, endSec: 172 }] });
    if (req.method === 'POST' && url.pathname === '/playback/v2/ott-anime-02/heartbeat') { history.add('ott-anime-02'); return send(200, { ok: true }); }
    if (req.method === 'GET' && url.pathname === '/content/v2/discover/watch-history') return send(200, { items: history.size ? [item] : [], total: history.size });
    return send(404, { error: 'not_found' });
  });

  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', () => resolve()); });
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Expected TCP address from OTT fallback server');
  }
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve) => { server.close(() => resolve()); }),
  };
}

describe('Live Streaming OTT HTTP Wire Integration (Dual-Mode Lambda+DynamoDB / OTT_LIVE_URL)', () => {
  let handle: OttServerHandle | null = null;
  let baseUrl = process.env.OTT_LIVE_URL || '';

  before(async () => {
    if (!baseUrl) {
      if (fs.existsSync(SIBLING_SECURITY_PLANE)) {
        const mod = await import(SIBLING_SECURITY_PLANE);
        const services = mod.createServices(mod.mockSecurityPlaneConfig());
        handle = await mod.startLocalOttWireServer(services, 0);
      } else {
        handle = await startStandaloneOttFallback();
      }
      baseUrl = handle ? handle.baseUrl : '';
    }
  });

  after(async () => {
    if (handle) await handle.close();
  });

  it('should authenticate via Bearer JWT, select a profile, persist watchlist & playhead, and resolve HLS playback over real HTTP', async () => {
    const adapter = createStreamingOttBackendAdapter({ baseUrl });

    const session = await adapter.auth.signInWithPassword({ email: 'ott-user@example.com', password: 'secret' });
    assert.equal(session.authenticated, true);
    assert.ok(session.accessToken);

    const profiles = await adapter.profiles.list();
    assert.ok(profiles.length >= 1);
    const firstProfileId = profiles[0]?.id;
    assert.ok(typeof firstProfileId === 'string');
    await adapter.profiles.select(firstProfileId);

    const feed = await adapter.catalog.getHomeFeed();
    assert.ok(feed.hero);
    assert.ok(feed.rails.length >= 1);

    await adapter.userData.toggleWatchlist('ott-anime-02', true);
    const wl = await adapter.userData.getWatchlist();
    assert.ok(wl.some((item) => item.id === 'ott-anime-02'));

    const play = await adapter.playback.resolvePlaybackInfo('ott-anime-02');
    assert.equal(play.format, 'hls');
    assert.ok(play.skipSegments.length >= 1);

    await adapter.playback.reportProgress({ itemId: 'ott-anime-02', positionSec: 95, state: 'playing', sessionToken: play.sessionToken });
    const history = await adapter.userData.getWatchHistory();
    assert.ok(history.some((item) => item.id === 'ott-anime-02'));
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createJellyfinConnectionStore,
  normalizeJellyfinServerUrl,
  probeJellyfinServer,
  sanitizeJellyfinDiagnostic,
} from '../jellyfinConnectionStore.ts';

function createMemoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
    removeItem: (k) => { map.delete(k); },
  };
}

describe('jellyfinConnectionStore', () => {
  it('normalizes HTTP(S) URLs and rejects unsupported schemes', () => {
    assert.equal(normalizeJellyfinServerUrl(' https://jf.example.invalid:8443/media/// '), 'https://jf.example.invalid:8443/media');
    assert.equal(normalizeJellyfinServerUrl('http://127.0.0.1:8096/'), 'http://127.0.0.1:8096');
    assert.throws(() => normalizeJellyfinServerUrl('ftp://jf.example.invalid'), TypeError);
    assert.throws(() => normalizeJellyfinServerUrl('not a url'), TypeError);
  });

  it('sanitizes tokens, auth headers, and api_key query parameters from diagnostics', () => {
    const raw = 'Request failed Token="abc123token" X-Emby-Token=xyz999 Bearer secret-jwt https://jf.example.invalid/stream?foo=1&api_key=tok_secret&bar=2 rawtok123';
    const clean = sanitizeJellyfinDiagnostic(raw, 'rawtok123');
    assert.equal(clean.includes('abc123token'), false);
    assert.equal(clean.includes('xyz999'), false);
    assert.equal(clean.includes('secret-jwt'), false);
    assert.equal(clean.includes('tok_secret'), false);
    assert.equal(clean.includes('rawtok123'), false);
    assert.ok(clean.includes('api_key=[redacted]'));
  });

  it('persists, redacts, switches, disconnects, removes, and notifies subscribers', () => {
    const storage = createMemoryStorage();
    const storeA = createJellyfinConnectionStore({ storage, storageKey: 'test:jf' });
    let ticks = 0;
    const unsub = storeA.subscribe(() => { ticks += 1; });

    const saved = storeA.setConnection({
      serverUrl: 'https://nas.example.invalid/',
      serverName: 'Home NAS',
      userId: 'u-1',
      username: 'alex',
      accessToken: 'tok-abc-123',
      serverVersion: '10.10.6',
    });
    assert.equal(saved.serverUrl, 'https://nas.example.invalid');
    assert.equal(ticks, 1);

    const summary = storeA.getRedactedSummary();
    assert.deepEqual(summary, {
      connected: true,
      serverUrl: 'https://nas.example.invalid',
      serverName: 'Home NAS',
      userId: 'u-1',
      username: 'alex',
    });
    assert.equal('accessToken' in summary, false);

    const storeB = createJellyfinConnectionStore({ storage, storageKey: 'test:jf' });
    assert.equal(storeB.getConnection()?.accessToken, 'tok-abc-123');

    storeB.setConnection({
      serverUrl: 'http://127.0.0.1:8096',
      serverName: 'Loopback Dev',
      userId: 'u-2',
      username: 'dev',
      accessToken: 'tok-dev-456',
    });
    assert.equal(storeB.listSavedServers().length, 2);
    assert.equal(storeB.switchServer('https://nas.example.invalid')?.userId, 'u-1');

    storeB.disconnect();
    assert.equal(storeB.getConnection(), null);
    assert.equal(storeB.listSavedServers().length, 2);

    assert.equal(storeB.removeServer('http://127.0.0.1:8096'), false);
    assert.equal(storeB.switchServer('https://nas.example.invalid')?.serverName, 'Home NAS');
    assert.equal(storeB.removeServer('https://nas.example.invalid'), true);
    assert.equal(storeB.listSavedServers().length, 0);

    unsub();
    storeA.disconnect();
    assert.equal(ticks, 1);
  });

  it('recovers cleanly from corrupt JSON in browser storage', () => {
    const storage = createMemoryStorage();
    storage.setItem('test:bad', '{not-json');
    const store = createJellyfinConnectionStore({ storage, storageKey: 'test:bad' });
    assert.equal(store.getConnection(), null);
    assert.deepEqual(store.listSavedServers(), []);
  });

  it('probes /System/Info/Public and diagnoses invalid URL, Mixed Content, HTTP errors, timeouts, and PNA/CORS blocks', async () => {
    const badUrl = await probeJellyfinServer('bad://url');
    assert.equal(badUrl.ok, false);
    assert.equal(badUrl.errorCode, 'INVALID_URL');

    const mixed = await probeJellyfinServer('http://remote.example.invalid:8096', { pageProtocol: 'https:' });
    assert.equal(mixed.ok, false);
    assert.equal(mixed.errorCode, 'MIXED_CONTENT');

    const okLoopback = await probeJellyfinServer('http://127.0.0.1:8096/', {
      pageProtocol: 'https:',
      fetchImpl: async () => new Response(JSON.stringify({ ServerName: 'Living Room', Version: '10.10.7' }), { status: 200 }),
    });
    assert.equal(okLoopback.ok, true);
    assert.equal(okLoopback.serverName, 'Living Room');
    assert.equal(okLoopback.version, '10.10.7');
    assert.ok(okLoopback.message.includes('Living Room v10.10.7'));

    const httpErr = await probeJellyfinServer('https://jf.example.invalid', {
      fetchImpl: async () => new Response('down', { status: 503 }),
    });
    assert.equal(httpErr.errorCode, 'HTTP_ERROR');

    const timeout = await probeJellyfinServer('https://jf.example.invalid', {
      timeoutMs: 25,
      fetchImpl: async () => { const e = new Error('aborted'); e.name = 'TimeoutError'; throw e; },
    });
    assert.equal(timeout.errorCode, 'TIMEOUT');

    const corsErr = await probeJellyfinServer('https://jf.example.invalid', {
      pageProtocol: 'https:',
      fetchImpl: async () => { throw new Error('Failed to fetch Bearer leaked_tok'); },
    });
    assert.equal(corsErr.errorCode, 'CORS_OR_PNA_BLOCKED');
    assert.ok(corsErr.message.startsWith('CORS/PNA:'));
    assert.equal(corsErr.message.includes('leaked_tok'), false);
  });
});

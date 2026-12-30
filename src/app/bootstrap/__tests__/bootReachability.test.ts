import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  FAST_FAIL_BOOT_TIMEOUT_MS,
  FAST_FAIL_MAX_RETRIES,
  classifyBootFailure,
  verifyLiveBootReachability,
} from '../../browserEntry.ts';

describe('bootReachability fast-fail gate', () => {
  it('uses a 1500ms timeout and maxRetries: 0 for live boot reachability', () => {
    assert.equal(FAST_FAIL_BOOT_TIMEOUT_MS, 1500);
    assert.equal(FAST_FAIL_MAX_RETRIES, 0);
  });

  it('skips probing for non-live in-memory modes', async () => {
    let fetchCalls = 0;
    const res = await verifyLiveBootReachability({
      mode: 'jellyfin',
      serverUrl: 'http://localhost:8096',
      routePath: '/player/item-42',
      hasSavedToken: false,
      fetchImpl: async () => {
        fetchCalls += 1;
        throw new Error('should not be called');
      },
    });
    assert.deepEqual(res, { ok: true });
    assert.equal(fetchCalls, 0);
  });

  it('fails fast with ERR-NET-001 and preserves /player/:id when live server is unreachable (0 retries)', async () => {
    let fetchCalls = 0;
    const res = await verifyLiveBootReachability({
      mode: 'jellyfin-live',
      serverUrl: 'http://offline-jellyfin.local:8096',
      routePath: '/player/ep-99',
      hasSavedToken: true,
      pageProtocol: 'http:',
      fetchImpl: async () => {
        fetchCalls += 1;
        throw new Error('ECONNREFUSED');
      },
    });
    assert.equal(fetchCalls, 1);
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, 'ERR-NET-001');
      assert.equal(res.category, 'network');
      assert.equal(res.retryable, true);
      assert.equal(res.preservedRoutePath, '/player/ep-99');
    }
  });

  it('returns ERR-AUTH-001 when server is reachable but no saved access token is present', async () => {
    const res = await verifyLiveBootReachability({
      mode: 'jellyfin-live',
      serverUrl: 'http://live-jellyfin.local:8096',
      routePath: '/player/movie-7',
      hasSavedToken: false,
      pageProtocol: 'http:',
      fetchImpl: async () =>
        new Response(JSON.stringify({ ServerName: 'HomeJF', Version: '10.9.11' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    });
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, 'ERR-AUTH-001');
      assert.equal(res.category, 'auth');
      assert.equal(res.preservedRoutePath, '/player/movie-7');
    }
  });

  it('classifies 401/403 exceptions as ERR-AUTH-001 and other errors as ERR-NET-001', () => {
    const authErr = classifyBootFailure(new Error('HTTP 401 Unauthorized'), '/player/1', 'http://jf.local');
    assert.equal(authErr.code, 'ERR-AUTH-001');
    assert.equal(authErr.category, 'auth');
    assert.equal(authErr.preservedRoutePath, '/player/1');

    const netErr = classifyBootFailure(new Error('Socket timeout'), '/player/2', 'http://jf.local');
    assert.equal(netErr.code, 'ERR-NET-001');
    assert.equal(netErr.category, 'network');
    assert.equal(netErr.preservedRoutePath, '/player/2');
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BOOT_ERROR_CATEGORY,
  BOOT_ERROR_CODE,
  BOOT_ERROR_REGISTRY,
  FAST_FAIL_BOOT_TIMEOUT_MS,
  FAST_FAIL_MAX_RETRIES,
  RUNTIME_MODE,
  classifyBootFailure,
  isBootErrorCategory,
  isBootErrorCode,
  isRuntimeMode,
  verifyLiveBootReachability,
} from '../../browserEntry.ts';
import { CONNECTION_STEP, isConnectionStep } from '../../../shared/state/index.ts';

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
    const authErr = classifyBootFailure(new Error('HTTP 401 Unauthorized'), '/player/1');
    assert.equal(authErr.code, 'ERR-AUTH-001');
    assert.equal(authErr.category, 'auth');
    assert.equal(authErr.preservedRoutePath, '/player/1');

    const netErr = classifyBootFailure(new Error('Socket timeout'), '/player/2');
    assert.equal(netErr.code, 'ERR-NET-001');
    assert.equal(netErr.category, 'network');
    assert.equal(netErr.preservedRoutePath, '/player/2');
  });

  it('validates closed-world enum objects and runtime guards for boot and connection domains', () => {
    assert.equal(isBootErrorCode(BOOT_ERROR_CODE.NETWORK), true);
    assert.equal(isBootErrorCode(BOOT_ERROR_CODE.AUTH), true);
    assert.equal(isBootErrorCode('ERR-OTHER-999'), false);

    assert.equal(isBootErrorCategory(BOOT_ERROR_CATEGORY.NETWORK), true);
    assert.equal(isBootErrorCategory(BOOT_ERROR_CATEGORY.AUTH), true);
    assert.equal(isBootErrorCategory('unknown'), false);

    assert.equal(isConnectionStep(CONNECTION_STEP.DISCONNECTED), true);
    assert.equal(isConnectionStep(CONNECTION_STEP.SIGNED_IN), true);
    assert.equal(isConnectionStep('Disconnected'), false);

    assert.equal(isRuntimeMode(RUNTIME_MODE.JELLYFIN), true);
    assert.equal(isRuntimeMode(RUNTIME_MODE.JELLYFIN_LIVE), true);
    assert.equal(isRuntimeMode(RUNTIME_MODE.OTT), true);
    assert.equal(isRuntimeMode('invalid-mode'), false);
  });

  it('validates /Users/Me when accessToken is provided and fails with ERR-AUTH-001 on 401', async () => {
    const mockFetch = (status: number, meBody: unknown): typeof fetch => async (input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('/System/Info/Public')) return Response.json({ ServerName: 'HomeJF', Version: '10.9.11' });
      return new Response(JSON.stringify(meBody), { status, headers: { 'content-type': 'application/json' } });
    };

    const expired = await verifyLiveBootReachability({
      mode: 'jellyfin-live', serverUrl: 'http://live-jellyfin.local:8096', routePath: '/player/1',
      hasSavedToken: true, accessToken: 'stale-tok', userId: 'u-1', pageProtocol: 'http:',
      fetchImpl: mockFetch(401, {}),
    });
    assert.equal(expired.ok, false);
    if (!expired.ok) assert.equal(expired.code, 'ERR-AUTH-001');

    const ok = await verifyLiveBootReachability({
      mode: 'jellyfin-live', serverUrl: 'http://live-jellyfin.local:8096', routePath: '/player/1',
      hasSavedToken: true, accessToken: 'valid-tok', userId: null, pageProtocol: 'http:',
      fetchImpl: mockFetch(200, { Id: 'u-99', Name: 'brad' }),
    });
    assert.deepEqual(ok, { ok: true });
  });

  it('couples every BOOT_ERROR_CODE to a frozen BOOT_ERROR_REGISTRY descriptor', () => {
    assert.equal(Object.isFrozen(BOOT_ERROR_REGISTRY), true);
    for (const code of Object.values(BOOT_ERROR_CODE)) {
      const descriptor = BOOT_ERROR_REGISTRY[code];
      assert.equal(Object.isFrozen(descriptor), true);
      assert.equal(descriptor.code, code);
      assert.equal(isBootErrorCategory(descriptor.category), true);
      assert.ok(descriptor.title.length > 0);
      assert.ok(descriptor.defaultMessage.length > 0);
      assert.equal(descriptor.retryable, true);
    }
  });
});

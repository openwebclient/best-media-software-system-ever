import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, it } from 'node:test';
import { createSecurityPlaneClient } from '../createSecurityPlaneClient.ts';

describe('createSecurityPlaneClient (Optional HTTP DI Boundary)', () => {
  describe('input validation', () => {
    it('should reject empty or non-string baseUrl synchronously with TypeError', () => {
      assert.throws(() => createSecurityPlaneClient({ baseUrl: '' }), TypeError);
      assert.throws(() => createSecurityPlaneClient({ baseUrl: '   ' }), TypeError);
      assert.throws(() => Reflect.apply(createSecurityPlaneClient, undefined, [null]), TypeError);
    });
  });

  describe('OpenAPI wire contract methods', () => {
    it('should speak device auth, code exchange, refresh rotation, playback authorization, heartbeat, and lease release over HTTP', async () => {
      const requests: Array<{
        method: string | undefined;
        url: string | undefined;
        auth: string | undefined;
        body: unknown;
      }> = [];
      const server = http.createServer(async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
        const body: unknown = chunks.length > 0 ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null;
        requests.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ code: 200, type: 'Success', message: 'ok', data: { leaseId: 'l-1' } }));
      });

      await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', () => resolve()); });
      const address = server.address();
      assert.ok(address && typeof address === 'object');
      const { port } = address;

      try {
        const client = createSecurityPlaneClient({ baseUrl: `http://127.0.0.1:${port}///` });

        const start = await client.startDeviceAuth('tv-1');
        assert.equal(start.code, 200);

        const approve = await client.approveDeviceCode({ userCode: 'ABCD-1234', userId: 'u-1', entitlements: { isPremium: true } });
        assert.equal(approve.code, 200);

        const token = await client.exchangeDeviceCode('dev-code-1');
        assert.equal(token.code, 200);

        const refreshed = await client.rotateRefreshToken('fam-1', 'rt-1');
        assert.equal(refreshed.code, 200);

        const auth = await client.authorizePlayback({
          accessToken: 'jwt-1',
          mediaId: 'ep-1',
          requiresPremium: true,
        });
        assert.equal(auth.data?.['leaseId'], 'l-1');

        await client.heartbeatLease('u-1', 'l-1');
        await client.releaseLease('u/1', 'l/1');

        assert.equal(requests[0]?.url, '/v1/device-auth/start');
        assert.deepEqual(requests[0]?.body, { deviceId: 'tv-1', clientClass: 'smart-tv' });

        assert.equal(requests[1]?.url, '/v1/device-auth/approve');
        assert.deepEqual(requests[1]?.body, { userCode: 'ABCD-1234', userId: 'u-1', entitlements: { isPremium: true } });

        assert.equal(requests[2]?.url, '/v1/device-auth/token');
        assert.deepEqual(requests[2]?.body, { deviceCode: 'dev-code-1' });

        assert.equal(requests[3]?.url, '/v1/tokens/refresh');
        assert.deepEqual(requests[3]?.body, { familyId: 'fam-1', refreshToken: 'rt-1' });

        assert.equal(requests[4]?.url, '/v1/playback/authorize');
        assert.equal(requests[4]?.auth, 'Bearer jwt-1');
        assert.deepEqual(requests[4]?.body, { mediaId: 'ep-1', requiresPremium: true });

        assert.equal(requests[5]?.url, '/v1/playback/heartbeat');
        assert.deepEqual(requests[5]?.body, { userId: 'u-1', leaseId: 'l-1' });

        assert.equal(requests[6]?.method, 'DELETE');
        assert.equal(requests[6]?.url, '/v1/playback/leases/l%2F1?userId=u%2F1');
      } finally {
        await new Promise<void>((resolve) => { server.close(() => resolve()); });
      }
    });

    it('should support an injected custom fetchImpl without touching global fetch', async () => {
      const seen: Array<{ url: string | URL | Request; init: RequestInit | undefined }> = [];
      const customFetch: typeof fetch = async (url, init) => {
        seen.push({ url, init });
        return new Response(JSON.stringify({ code: 200, type: 'Success', message: 'ok', data: { ok: true } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      };

      const client = createSecurityPlaneClient({
        baseUrl: 'https://security.example.com/',
        fetchImpl: customFetch,
      });

      const res = await client.startDeviceAuth('web-1', 'desktop-web');
      assert.equal(res.code, 200);
      assert.equal(seen[0]?.url, 'https://security.example.com/v1/device-auth/start');
    });

    it('should normalize non-JSON and empty HTTP error responses without throwing JSON parse errors', async () => {
      let step = 0;
      const client = createSecurityPlaneClient({
        baseUrl: 'https://security.example.com',
        fetchImpl: async () => {
          step += 1;
          if (step === 1) return new Response('<html>503 Service Unavailable</html>', { status: 503 });
          return new Response('', { status: 502, statusText: 'Bad Gateway' });
        },
      });

      const r503 = await client.rotateRefreshToken('fam-1', 'rt-1');
      assert.equal(r503.code, 503);
      assert.equal(r503.type, 'HttpError');

      const r502 = await client.rotateRefreshToken('fam-1', 'rt-1');
      assert.equal(r502.code, 502);
      assert.equal(r502.message, 'Bad Gateway');
    });
  });
});

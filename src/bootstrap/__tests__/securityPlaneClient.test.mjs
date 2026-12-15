import assert from 'node:assert/strict';
import http from 'node:http';
import { describe, it } from 'node:test';
import { createSecurityPlaneClient } from '../createSecurityPlaneClient.ts';

describe('createSecurityPlaneClient (Optional HTTP DI Boundary)', () => {
  describe('input validation', () => {
    it('should reject empty or non-string baseUrl synchronously with TypeError', () => {
      assert.throws(() => createSecurityPlaneClient({ baseUrl: '' }), TypeError);
      assert.throws(() => createSecurityPlaneClient({ baseUrl: '   ' }), TypeError);
      assert.throws(() => createSecurityPlaneClient(null), TypeError);
    });
  });

  describe('OpenAPI wire contract methods', () => {
    it('should speak device auth, code exchange, refresh rotation, playback authorization, heartbeat, and lease release over HTTP', async () => {
      const requests = [];
      const server = http.createServer(async (req, res) => {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const body = chunks.length > 0 ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null;
        requests.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ code: 200, type: 'Success', message: 'ok', data: { leaseId: 'l-1' } }));
      });

      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();

      try {
        const client = createSecurityPlaneClient({ baseUrl: `http://127.0.0.1:${port}///` });

        const start = await client.startDeviceAuth('tv-1');
        assert.equal(start.code, 200);

        const token = await client.exchangeDeviceCode('dev-code-1');
        assert.equal(token.code, 200);

        const refreshed = await client.rotateRefreshToken('fam-1', 'rt-1');
        assert.equal(refreshed.code, 200);

        const auth = await client.authorizePlayback({
          accessToken: 'jwt-1',
          mediaId: 'ep-1',
          requiresPremium: true,
        });
        assert.equal(auth.data.leaseId, 'l-1');

        await client.heartbeatLease('u-1', 'l-1');
        await client.releaseLease('u/1', 'l/1');

        assert.equal(requests[0].url, '/v1/device-auth/start');
        assert.deepEqual(requests[0].body, { deviceId: 'tv-1', clientClass: 'smart-tv' });

        assert.equal(requests[1].url, '/v1/device-auth/token');
        assert.deepEqual(requests[1].body, { deviceCode: 'dev-code-1' });

        assert.equal(requests[2].url, '/v1/tokens/refresh');
        assert.deepEqual(requests[2].body, { familyId: 'fam-1', refreshToken: 'rt-1' });

        assert.equal(requests[3].url, '/v1/playback/authorize');
        assert.equal(requests[3].auth, 'Bearer jwt-1');
        assert.deepEqual(requests[3].body, { mediaId: 'ep-1', requiresPremium: true });

        assert.equal(requests[4].url, '/v1/playback/heartbeat');
        assert.deepEqual(requests[4].body, { userId: 'u-1', leaseId: 'l-1' });

        assert.equal(requests[5].method, 'DELETE');
        assert.equal(requests[5].url, '/v1/playback/leases/l%2F1?userId=u%2F1');
      } finally {
        await new Promise((resolve) => server.close(resolve));
      }
    });

    it('should support an injected custom fetchImpl without touching global fetch', async () => {
      const seen = [];
      const customFetch = async (url, init) => {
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
      assert.equal(seen[0].url, 'https://security.example.com/v1/device-auth/start');
    });
  });
});

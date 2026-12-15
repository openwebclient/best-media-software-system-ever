import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  BEX_CODES,
  createServices,
  mockSecurityPlaneConfig,
  startLocalWireServer,
} from '../../openclient-security-plane/dist/src/index.js';
import { createSecurityPlaneClient } from '../src/bootstrap/createSecurityPlaneClient.ts';

describe('Cross-Repo Security Plane Wire Integration (Composer DI <-> OpenClient Security Plane)', () => {
  let serverHandle = null;
  let baseUrl = process.env.SECURITY_PLANE_LIVE_URL || '';

  before(async () => {
    if (!baseUrl) {
      const services = createServices(mockSecurityPlaneConfig());
      serverHandle = await startLocalWireServer(services, 0);
      baseUrl = serverHandle.baseUrl;
    }
  });

  after(async () => {
    if (serverHandle) await serverHandle.close();
  });

  async function approveDeviceCode(userCode, userId, maxConcurrentStreams = 1) {
    const res = await fetch(`${baseUrl}/v1/device-auth/approve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        userCode,
        userId,
        entitlements: {
          isPremium: true,
          maxConcurrentStreams,
          maxMaturityRating: 'TV-MA',
          countryCode: 'US',
        },
      }),
    });
    assert.equal(res.status, 200);
    return res.json();
  }

  describe('RFC 8628 QR activation, token rotation, and concurrent playback lease enforcement', () => {
    it('should activate TV-1, rotate refresh tokens, enforce BEX-STREAM-LIMIT-REACHED on TV-2, and authorize TV-2 after lease release', async () => {
      const client = createSecurityPlaneClient({ baseUrl });
      const userId = 'user-cross-repo-1';

      // 1. TV-1 RFC 8628 QR device activation
      const start1 = await client.startDeviceAuth('tizen-tv-living-room', 'smart-tv');
      assert.equal(start1.code, 201);
      assert.ok(start1.data?.deviceCode);
      assert.ok(start1.data?.userCode);

      await approveDeviceCode(start1.data.userCode, userId, 1);

      const token1 = await client.exchangeDeviceCode(start1.data.deviceCode);
      assert.equal(token1.code, 200);
      assert.ok(token1.data?.accessToken);
      assert.ok(token1.data?.refreshToken);
      assert.ok(token1.data?.familyId);

      // 2. Refresh token rotation & replay defense
      const rotated = await client.rotateRefreshToken(token1.data.familyId, token1.data.refreshToken);
      assert.equal(rotated.code, 200);
      assert.equal(rotated.data?.generation, 2);

      const replay = await client.rotateRefreshToken(token1.data.familyId, token1.data.refreshToken);
      assert.equal(replay.code, 401);
      assert.equal(replay.data?.errorCode, 'TOKEN_REUSE_REVOKED');

      // 3. TV-1 playback lease authorization & heartbeat
      const auth1 = await client.authorizePlayback({
        accessToken: token1.data.accessToken,
        mediaId: 'feature-001',
        requiresPremium: true,
        maturityRating: 'PG-13',
      });
      assert.equal(auth1.code, 200);
      assert.ok(auth1.data?.leaseId);
      assert.ok(auth1.data?.cloudfrontCookies?.['CloudFront-Signature']);

      const hb = await client.heartbeatLease(userId, auth1.data.leaseId);
      assert.equal(hb.code, 200);

      // 4. TV-2 activation for same user -> blocked by BEX-STREAM-LIMIT-REACHED (429)
      const start2 = await client.startDeviceAuth('webos-tv-bedroom', 'smart-tv');
      assert.equal(start2.code, 201);
      await approveDeviceCode(start2.data.userCode, userId, 1);
      const token2 = await client.exchangeDeviceCode(start2.data.deviceCode);
      assert.equal(token2.code, 200);

      const blocked = await client.authorizePlayback({
        accessToken: token2.data.accessToken,
        mediaId: 'feature-001',
        requiresPremium: true,
      });
      assert.equal(blocked.code, 429);
      assert.equal(blocked.data?.errorCode, BEX_CODES.STREAM_LIMIT_REACHED);

      // 5. Release TV-1 lease -> TV-2 is now authorized!
      const released = await client.releaseLease(userId, auth1.data.leaseId);
      assert.equal(released.code, 200);

      const auth2 = await client.authorizePlayback({
        accessToken: token2.data.accessToken,
        mediaId: 'feature-001',
        requiresPremium: true,
      });
      assert.equal(auth2.code, 200);
      assert.ok(auth2.data?.leaseId);
      assert.notEqual(auth2.data.leaseId, auth1.data.leaseId);
    });
  });
});

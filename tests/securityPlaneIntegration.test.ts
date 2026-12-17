import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { createSecurityPlaneClient } from '../src/bootstrap/createSecurityPlaneClient.ts';
import {
  STREAM_LIMIT_CODE,
  startFallbackSecurityPlaneMock,
  type SecurityPlaneMockHandle,
} from './helpers/securityPlaneWireMock.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SIBLING_SECURITY_PLANE = path.resolve(__dirname, '../../openclient-security-plane/dist/src/index.js');

function requireString(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value) {
    assert.fail(`Expected non-empty string for ${label}`);
  }
  return value;
}

describe('Cross-Repo Security Plane Wire Integration (Composer DI <-> OpenClient Security Plane)', () => {
  let serverHandle: SecurityPlaneMockHandle | null = null;
  let baseUrl = process.env.SECURITY_PLANE_LIVE_URL || '';
  let streamLimitCode = STREAM_LIMIT_CODE;

  before(async () => {
    if (!baseUrl) {
      if (fs.existsSync(SIBLING_SECURITY_PLANE)) {
        const mod = await import(SIBLING_SECURITY_PLANE);
        streamLimitCode = mod.BEX_CODES.STREAM_LIMIT_REACHED;
        const services = mod.createServices(mod.mockSecurityPlaneConfig());
        serverHandle = await mod.startLocalWireServer(services, 0);
      } else {
        serverHandle = await startFallbackSecurityPlaneMock();
      }
      baseUrl = serverHandle ? serverHandle.baseUrl : '';
    }
  });

  after(async () => {
    if (serverHandle) await serverHandle.close();
  });

  async function approveDeviceCode(userCode: string, userId: string, maxConcurrentStreams = 1): Promise<unknown> {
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
      const start1DeviceCode = requireString(start1.data?.deviceCode, 'start1.data.deviceCode');
      const start1UserCode = requireString(start1.data?.userCode, 'start1.data.userCode');

      await approveDeviceCode(start1UserCode, userId, 1);

      const token1 = await client.exchangeDeviceCode(start1DeviceCode);
      assert.equal(token1.code, 200);
      const token1Access = requireString(token1.data?.accessToken, 'token1.data.accessToken');
      const token1Refresh = requireString(token1.data?.refreshToken, 'token1.data.refreshToken');
      const token1Family = requireString(token1.data?.familyId, 'token1.data.familyId');

      // 2. Refresh token rotation & replay defense
      const rotated = await client.rotateRefreshToken(token1Family, token1Refresh);
      assert.equal(rotated.code, 200);
      assert.equal(rotated.data?.generation, 2);

      const replay = await client.rotateRefreshToken(token1Family, token1Refresh);
      assert.equal(replay.code, 401);
      assert.equal(replay.data?.errorCode, 'TOKEN_REUSE_REVOKED');

      // 3. TV-1 playback lease authorization & heartbeat
      const auth1 = await client.authorizePlayback({
        accessToken: token1Access,
        mediaId: 'feature-001',
        requiresPremium: true,
        maturityRating: 'PG-13',
      });
      assert.equal(auth1.code, 200);
      const auth1LeaseId = requireString(auth1.data?.leaseId, 'auth1.data.leaseId');
      const cookies = auth1.data?.cloudfrontCookies;
      assert.ok(typeof cookies === 'object' && cookies !== null && Reflect.get(cookies, 'CloudFront-Signature'));

      const hb = await client.heartbeatLease(userId, auth1LeaseId);
      assert.equal(hb.code, 200);

      // 4. TV-2 activation for same user -> blocked by BEX-STREAM-LIMIT-REACHED (429)
      const start2 = await client.startDeviceAuth('webos-tv-bedroom', 'smart-tv');
      assert.equal(start2.code, 201);
      const start2UserCode = requireString(start2.data?.userCode, 'start2.data.userCode');
      const start2DeviceCode = requireString(start2.data?.deviceCode, 'start2.data.deviceCode');
      await approveDeviceCode(start2UserCode, userId, 1);
      const token2 = await client.exchangeDeviceCode(start2DeviceCode);
      assert.equal(token2.code, 200);
      const token2Access = requireString(token2.data?.accessToken, 'token2.data.accessToken');

      const blocked = await client.authorizePlayback({
        accessToken: token2Access,
        mediaId: 'feature-001',
        requiresPremium: true,
      });
      assert.equal(blocked.code, 429);
      assert.equal(blocked.data?.errorCode, streamLimitCode);

      // 5. Release TV-1 lease -> TV-2 is now authorized!
      const released = await client.releaseLease(userId, auth1LeaseId);
      assert.equal(released.code, 200);

      const auth2 = await client.authorizePlayback({
        accessToken: token2Access,
        mediaId: 'feature-001',
        requiresPremium: true,
      });
      assert.equal(auth2.code, 200);
      const auth2LeaseId = requireString(auth2.data?.leaseId, 'auth2.data.leaseId');
      assert.notEqual(auth2LeaseId, auth1LeaseId);
    });
  });
});

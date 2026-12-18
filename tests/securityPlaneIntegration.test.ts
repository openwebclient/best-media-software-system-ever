import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { BEX_ERROR_CODES } from '../src/bootstrap/bexGateMapper.ts';
import { createSecurityPlaneClient } from '../src/bootstrap/createSecurityPlaneClient.ts';
import {
  createZeroTrustSessionController,
  type ZeroTrustSessionEvent,
} from '../src/bootstrap/zeroTrustSessionController.ts';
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
      if (process.env.FORCE_FALLBACK_SECURITY_MOCK !== '1' && fs.existsSync(SIBLING_SECURITY_PLANE)) {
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

  describe('Low-level HTTP DI client wire verification', () => {
    it('should activate TV-1, rotate refresh tokens, enforce BEX-STREAM-LIMIT-REACHED on TV-2, and authorize TV-2 after lease release', async () => {
      const client = createSecurityPlaneClient({ baseUrl });
      const userId = 'user-cross-repo-1';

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

      const rotated = await client.rotateRefreshToken(token1Family, token1Refresh);
      assert.equal(rotated.code, 200);
      assert.equal(rotated.data?.generation, 2);

      const replay = await client.rotateRefreshToken(token1Family, token1Refresh);
      assert.equal(replay.code, 401);
      assert.equal(replay.data?.errorCode, BEX_ERROR_CODES.TOKEN_REUSE_REVOKED);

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

  describe('Two concurrent simulated TV + Browser ZeroTrustSessionController sessions over live HTTP', () => {
    it('should run RFC 8628 QR activation, transient 503 refresh survival, replay-revocation logout, and 429 BEX-STREAM-LIMIT-REACHED across TV + Browser sessions', async () => {
      const userId = 'user-dual-session-2';
      const tvEvents: ZeroTrustSessionEvent[] = [];
      let injectTransient503 = false;

      const flakyFetch: typeof fetch = async (input, init) => {
        if (injectTransient503 && String(input).endsWith('/v1/tokens/refresh')) {
          injectTransient503 = false;
          return new Response(JSON.stringify({ code: 503, type: 'ServiceUnavailable', message: 'Gateway blip' }), {
            status: 503,
            headers: { 'content-type': 'application/json' },
          });
        }
        return globalThis.fetch(input, init);
      };

      const tvSession = createZeroTrustSessionController({
        baseUrl,
        deviceId: 'samsung-tizen-living',
        clientClass: 'smart-tv',
        fetchImpl: flakyFetch,
        onEvent: (ev) => tvEvents.push(ev),
      });
      const browserSession = createZeroTrustSessionController({
        baseUrl,
        deviceId: 'chrome-desktop-office',
        clientClass: 'desktop-web',
      });

      // 1. RFC 8628 QR activation for TV: pending -> second-screen approve -> approved
      const tvChallenge = await tvSession.startDeviceActivation();
      assert.ok(tvChallenge.userCode.length >= 6);
      assert.ok(tvChallenge.verificationUriComplete.includes(encodeURIComponent(tvChallenge.userCode)));

      const beforeApprove = await tvSession.pollActivationToken(tvChallenge.deviceCode);
      assert.equal(beforeApprove.status, 'pending');

      await tvSession.approveDeviceCode({
        userCode: tvChallenge.userCode,
        userId,
        entitlements: { isPremium: true, maxConcurrentStreams: 1, maxMaturityRating: 'TV-MA', countryCode: 'US' },
      });

      const tvApproved = await tvSession.pollActivationToken(tvChallenge.deviceCode);
      assert.equal(tvApproved.status, 'approved');
      const gen1Refresh = tvApproved.session.refreshToken;

      // 2. Transient 503 during refresh preserves active TV session, then single-flight refresh succeeds
      injectTransient503 = true;
      const blip = await tvSession.refreshSession();
      assert.equal(blip.outcome, 'transient-error');
      assert.equal(blip.statusCode, 503);
      assert.equal(tvSession.getSession()?.refreshToken, gen1Refresh);

      const [rA, rB] = await Promise.all([tvSession.refreshSession(), tvSession.refreshSession()]);
      assert.equal(rA.outcome, 'refreshed');
      assert.equal(rB.session?.generation, 2);
      assert.equal(tvSession.getSession()?.generation, 2);

      // 3. TV acquires concurrent playback lease #1
      const tvPlay = await tvSession.authorizePlayback({ mediaId: 'anime-ep-12', requiresPremium: true, maturityRating: 'PG-13' });
      assert.equal(tvPlay.authorized, true);
      const tvLeaseId = requireString(tvPlay.leaseId, 'tvPlay.leaseId');

      // 4. Browser activates for the same user and hits 429 BEX-STREAM-LIMIT-REACHED
      const webChallenge = await browserSession.startDeviceActivation();
      await browserSession.approveDeviceCode({
        userCode: webChallenge.userCode,
        userId,
        entitlements: { isPremium: true, maxConcurrentStreams: 1, maxMaturityRating: 'TV-MA', countryCode: 'US' },
      });
      const webApproved = await browserSession.pollActivationToken(webChallenge.deviceCode);
      assert.equal(webApproved.status, 'approved');

      const webBlocked = await browserSession.authorizePlayback({ mediaId: 'anime-ep-12', requiresPremium: true });
      assert.equal(webBlocked.authorized, false);
      assert.equal(webBlocked.statusCode, 429);
      assert.equal(webBlocked.gate?.code, BEX_ERROR_CODES.STREAM_LIMIT_REACHED);
      assert.equal(webBlocked.gate?.ctaAction, 'release-other-stream');
      assert.equal(webBlocked.gate?.maxConcurrentStreams, 1);

      // 5. Release TV lease -> Browser playback now succeeds with signed cookies
      const released = await tvSession.releaseLease(userId, tvLeaseId);
      assert.equal(released.code, 200);

      const webPlay = await browserSession.authorizePlayback({ mediaId: 'anime-ep-12', requiresPremium: true });
      assert.equal(webPlay.authorized, true);
      assert.ok(webPlay.cloudfrontCookies?.['CloudFront-Signature']);

      // 6. Replaying stale generation-1 refresh token triggers 401 TOKEN_REUSE_REVOKED & forced sign-out
      const staleSession = tvSession.getSession();
      assert.ok(staleSession);
      tvSession.setSession({ ...staleSession, refreshToken: gen1Refresh });
      const replay = await tvSession.refreshSession();
      assert.equal(replay.outcome, 'replay-revoked');
      assert.equal(replay.errorCode, BEX_ERROR_CODES.TOKEN_REUSE_REVOKED);
      assert.equal(tvSession.getSession(), null);
      assert.equal(tvEvents.some((ev) => ev.type === 'auth:replay-revoked'), true);
    });

    it('should enforce server-authoritative BEX-PREMIUM-REQUIRED, BEX-MATURED-CONTENT, and BEX-GEO-LOCATION gates over HTTP', async () => {
      const restrictedUser = createZeroTrustSessionController({
        baseUrl,
        deviceId: 'webos-kids-room',
        clientClass: 'smart-tv',
      });

      const challenge = await restrictedUser.startDeviceActivation();
      await restrictedUser.approveDeviceCode({
        userCode: challenge.userCode,
        userId: 'user-restricted-profile',
        entitlements: {
          isPremium: false,
          maxConcurrentStreams: 2,
          maxMaturityRating: 'PG',
          countryCode: 'CA',
        },
      });
      const approved = await restrictedUser.pollActivationToken(challenge.deviceCode);
      assert.equal(approved.status, 'approved');

      const premiumGate = await restrictedUser.authorizePlayback({ mediaId: 'simulcast-ep-1', requiresPremium: true });
      assert.equal(premiumGate.authorized, false);
      assert.equal(premiumGate.statusCode, 403);
      assert.equal(premiumGate.gate?.code, BEX_ERROR_CODES.PREMIUM_REQUIRED);
      assert.equal(premiumGate.gate?.ctaAction, 'upgrade-plan');

      const maturityGate = await restrictedUser.authorizePlayback({ mediaId: 'seinen-ep-1', maturityRating: 'TV-MA' });
      assert.equal(maturityGate.authorized, false);
      assert.equal(maturityGate.statusCode, 403);
      assert.equal(maturityGate.gate?.code, BEX_ERROR_CODES.MATURED_CONTENT);
      assert.equal(maturityGate.gate?.ctaAction, 'enter-maturity-pin');
      assert.equal(maturityGate.gate?.requiresPin, true);
      assert.equal(maturityGate.gate?.pinLength, 4);

      const geoGate = await restrictedUser.authorizePlayback({ mediaId: 'jp-exclusive-1', allowedCountries: ['JP', 'US'] });
      assert.equal(geoGate.authorized, false);
      assert.equal(geoGate.statusCode, 403);
      assert.equal(geoGate.gate?.code, BEX_ERROR_CODES.GEO_LOCATION);
      assert.equal(geoGate.gate?.ctaAction, 'dismiss-geo-notice');
    });
  });
});

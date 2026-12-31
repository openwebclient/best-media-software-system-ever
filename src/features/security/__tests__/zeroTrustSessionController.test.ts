import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BEX_ERROR_CODES,
  extractSecurityErrorCode,
  isReplayRevokedEnvelope,
  isTransientAuthStatus,
  mapBexUiGate,
} from '../bexGateMapper.ts';
import type { SecurityPlaneClient, SecurityPlaneEnvelope } from '../createSecurityPlaneClient.ts';
import {
  ACTIVATION_POLL_STATUS,
  REFRESH_OUTCOME,
  SIGN_OUT_REASON,
  ZERO_TRUST_CONSTANTS,
  ZERO_TRUST_EVENT,
  createZeroTrustSessionController,
  isActivationPollStatus,
  isRefreshOutcome,
  isSignOutReason,
  isZeroTrustSessionEventType,
  type ZeroTrustSession,
  type ZeroTrustSessionEvent,
} from '../zeroTrustSessionController.ts';

function makeSession(overrides: Partial<ZeroTrustSession> = {}): ZeroTrustSession {
  return {
    accessToken: 'jwt-gen-1',
    refreshToken: 'rt-gen-1',
    familyId: 'fam-1',
    generation: 1,
    expiresInSec: 900,
    ...overrides,
  };
}

function makeMockClient(overrides: Partial<SecurityPlaneClient> = {}): SecurityPlaneClient {
  const ok = (data: Record<string, unknown> = {}): Promise<SecurityPlaneEnvelope> =>
    Promise.resolve({ code: 200, type: 'Success', message: 'ok', data });

  return {
    startDeviceAuth: () => Promise.resolve({
      code: 201,
      type: 'Success',
      message: 'created',
      data: {
        deviceCode: 'dev-code-1',
        userCode: 'ABCD-1234',
        verificationUri: 'https://activate.example.com/tv',
        verificationUriComplete: 'https://activate.example.com/tv?user_code=ABCD-1234',
        intervalSec: 5,
        expiresAtEpochSec: 1799999999,
      },
    }),
    approveDeviceCode: () => ok({ approved: true }),
    exchangeDeviceCode: () => ok({
      accessToken: 'jwt-gen-1',
      refreshToken: 'rt-gen-1',
      familyId: 'fam-1',
      generation: 1,
      expiresInSec: 900,
    }),
    rotateRefreshToken: () => ok({
      accessToken: 'jwt-gen-2',
      refreshToken: 'rt-gen-2',
      familyId: 'fam-1',
      generation: 2,
      expiresInSec: 900,
    }),
    authorizePlayback: () => ok({
      leaseId: 'lease-1',
      signedManifestUrl: 'https://cdn.example.com/media/ep-1/master.m3u8',
      playbackToken: 'pb-tok-1',
      drmLicenseToken: 'drm-tok-1',
      cloudfrontCookies: { 'CloudFront-Signature': 'sig-1' },
    }),
    heartbeatLease: () => ok({ leaseId: 'lease-1' }),
    releaseLease: () => ok({ leaseId: 'lease-1', released: true }),
    ...overrides,
  };
}

describe('bexGateMapper (Server BEX-* & Auth Envelope Classification)', () => {
  it('should map 429 BEX-STREAM-LIMIT-REACHED with explicit active stream counts and release CTA', () => {
    const gate = mapBexUiGate({
      code: 429,
      type: 'Business Restriction',
      message: 'Concurrent stream limit (2) reached.',
      data: { errorCode: BEX_ERROR_CODES.STREAM_LIMIT_REACHED, activeStreams: 2, maxConcurrentStreams: 2 },
    });

    assert.ok(gate);
    assert.equal(gate.blocked, true);
    assert.equal(gate.httpStatus, 429);
    assert.equal(gate.code, BEX_ERROR_CODES.STREAM_LIMIT_REACHED);
    assert.equal(gate.ctaAction, 'release-other-stream');
    assert.equal(gate.activeStreams, 2);
    assert.equal(gate.maxConcurrentStreams, 2);
  });

  it('should parse stream limit count from message when explicit counts are omitted', () => {
    const gate = mapBexUiGate({
      code: 429,
      type: 'Business Restriction',
      message: 'Concurrent stream limit (1) reached.',
      data: { errorCode: BEX_ERROR_CODES.STREAM_LIMIT_REACHED },
    });

    assert.ok(gate);
    assert.equal(gate.activeStreams, 1);
    assert.equal(gate.maxConcurrentStreams, 1);
  });

  it('should map 403 BEX-PREMIUM-REQUIRED to upgrade-plan CTA', () => {
    const gate = mapBexUiGate({
      code: 403,
      type: 'Business Restriction',
      message: 'Active premium subscription required.',
      data: { errorCode: BEX_ERROR_CODES.PREMIUM_REQUIRED },
    });

    assert.ok(gate);
    assert.equal(gate.httpStatus, 403);
    assert.equal(gate.ctaAction, 'upgrade-plan');
    assert.equal(gate.requiresPin, undefined);
  });

  it('should map 403 BEX-MATURED-CONTENT to a 4-digit maturity PIN gate', () => {
    const gate = mapBexUiGate({
      code: 403,
      type: 'Business Restriction',
      message: 'Title exceeds profile maturity rating.',
      data: { errorCode: BEX_ERROR_CODES.MATURED_CONTENT },
    });

    assert.ok(gate);
    assert.equal(gate.httpStatus, 403);
    assert.equal(gate.ctaAction, 'enter-maturity-pin');
    assert.equal(gate.requiresPin, true);
    assert.equal(gate.pinLength, 4);
  });

  it('should map 403 BEX-GEO-LOCATION to regional licensing notice CTA', () => {
    const gate = mapBexUiGate({
      code: 403,
      type: 'Business Restriction',
      message: 'Title is unavailable in this territory.',
      data: { errorCode: BEX_ERROR_CODES.GEO_LOCATION },
    });

    assert.ok(gate);
    assert.equal(gate.httpStatus, 403);
    assert.equal(gate.ctaAction, 'dismiss-geo-notice');
  });

  it('should return null for non-BEX responses and classify replay & transient auth statuses accurately', () => {
    assert.equal(mapBexUiGate({ code: 200, type: 'Success', message: 'ok' }), null);
    assert.equal(mapBexUiGate({ code: 500, type: 'Internal', message: 'boom', data: { errorCode: 'OTHER' } }), null);
    assert.equal(mapBexUiGate(null), null);

    assert.equal(extractSecurityErrorCode({ code: 401, type: 'Err', message: 'x', data: { errorCode: 'TOKEN_REUSE_REVOKED' } }), 'TOKEN_REUSE_REVOKED');
    assert.equal(isReplayRevokedEnvelope({ code: 401, type: 'Err', message: 'x', data: { errorCode: 'TOKEN_REUSE_REVOKED' } }), true);
    assert.equal(isReplayRevokedEnvelope({ code: 401, type: 'Err', message: 'x', data: { errorCode: 'INVALID_REFRESH_TOKEN' } }), false);

    assert.equal(isTransientAuthStatus(0), true);
    assert.equal(isTransientAuthStatus(408), true);
    assert.equal(isTransientAuthStatus(429), true);
    assert.equal(isTransientAuthStatus(503), true);
    assert.equal(isTransientAuthStatus(401), false);
    assert.equal(isTransientAuthStatus(403), false);
  });
});

describe('createZeroTrustSessionController (RFC 8628 QR, Single-Flight Refresh & BEX-* Enforcement)', () => {
  it('should freeze closed-world zero-trust enum objects and validate runtime guards', () => {
    for (const obj of [ACTIVATION_POLL_STATUS, REFRESH_OUTCOME, ZERO_TRUST_EVENT, SIGN_OUT_REASON, ZERO_TRUST_CONSTANTS]) {
      assert.equal(Object.isFrozen(obj), true);
    }
    assert.equal(isActivationPollStatus('approved'), true);
    assert.equal(isActivationPollStatus('unknown'), false);
    assert.equal(isRefreshOutcome('refreshed'), true);
    assert.equal(isRefreshOutcome(null), false);
    assert.equal(isZeroTrustSessionEventType('auth:session-updated'), true);
    assert.equal(isZeroTrustSessionEventType('auth:bogus'), false);
    assert.equal(isSignOutReason('manual'), true);
    assert.equal(isSignOutReason('timeout'), false);
  });

  describe('configuration validation', () => {
    it('should reject missing baseUrl, env.SECURITY_PLANE_URL, and client with TypeError', () => {
      assert.throws(() => createZeroTrustSessionController({}), TypeError);
      assert.throws(() => createZeroTrustSessionController({ baseUrl: '   ' }), TypeError);
    });

    it('should accept SECURITY_PLANE_URL from injectable env map', () => {
      const controller = createZeroTrustSessionController({
        env: { SECURITY_PLANE_URL: 'https://security.example.com' },
        fetchImpl: async () => new Response(JSON.stringify({ code: 200, type: 'Success', message: 'ok' })),
      });
      assert.equal(controller.getSession(), null);
    });
  });

  describe('RFC 8628 Smart TV QR device activation', () => {
    it('should start device activation, derive verificationUriComplete fallback when omitted, and reject server errors', async () => {
      const controller = createZeroTrustSessionController({
        baseUrl: 'https://security.example.com',
        client: makeMockClient({
          startDeviceAuth: () => Promise.resolve({
            code: 201,
            type: 'Success',
            message: 'created',
            data: { deviceCode: 'dc-9', userCode: 'TV99-AA' },
          }),
        }),
      });

      const challenge = await controller.startDeviceActivation('tizen-tv-1', 'smart-tv');
      assert.equal(challenge.deviceCode, 'dc-9');
      assert.equal(challenge.userCode, 'TV99-AA');
      assert.equal(challenge.verificationUriComplete, 'https://security.example.com/activate?user_code=TV99-AA');
      assert.equal(challenge.intervalSec, 5);

      const failing = createZeroTrustSessionController({
        client: makeMockClient({
          startDeviceAuth: () => Promise.resolve({ code: 500, type: 'Error', message: 'upstream down' }),
        }),
      });
      await assert.rejects(() => failing.startDeviceActivation(), /upstream down/);
    });

    it('should transition pollActivationToken cleanly across pending, approved, denied, and expired states', async () => {
      const events: ZeroTrustSessionEvent[] = [];
      let step = 0;
      const responses: SecurityPlaneEnvelope[] = [
        { code: 428, type: 'Authorization Pending', message: 'waiting', data: { errorCode: 'AUTHORIZATION_PENDING' } },
        { code: 200, type: 'Success', message: 'issued', data: { accessToken: 'a1', refreshToken: 'r1', familyId: 'f1', generation: 1, expiresInSec: 600 } },
        { code: 403, type: 'Access Denied', message: 'user denied', data: { errorCode: 'ACCESS_DENIED' } },
        { code: 400, type: 'Invalid Grant', message: 'expired', data: { errorCode: 'EXPIRED_TOKEN' } },
      ];

      const controller = createZeroTrustSessionController({
        client: makeMockClient({ exchangeDeviceCode: () => Promise.resolve(responses[step++]!) }),
        onEvent: (ev) => events.push(ev),
      });

      const pending = await controller.pollActivationToken('dc-1');
      assert.equal(pending.status, 'pending');
      assert.equal(controller.getSession(), null);

      const approved = await controller.pollActivationToken('dc-1');
      assert.equal(approved.status, 'approved');
      assert.equal(approved.session.accessToken, 'a1');
      assert.equal(controller.getSession()?.familyId, 'f1');
      assert.equal(events[0]?.type, 'auth:session-updated');

      const denied = await controller.pollActivationToken('dc-2');
      assert.equal(denied.status, 'denied');

      const expired = await controller.pollActivationToken('dc-3');
      assert.equal(expired.status, 'expired');
    });
  });

  describe('single-flight 401 refresh, replay revocation, and transient outage survival', () => {
    it('should deduplicate concurrent refreshSession callers into exactly one POST /v1/tokens/refresh call', async () => {
      let refreshCalls = 0;
      const controller = createZeroTrustSessionController({
        initialSession: makeSession(),
        client: makeMockClient({
          rotateRefreshToken: async () => {
            refreshCalls += 1;
            await new Promise((resolve) => setTimeout(resolve, 15));
            return {
              code: 200,
              type: 'Success',
              message: 'rotated',
              data: { accessToken: 'jwt-gen-2', refreshToken: 'rt-gen-2', familyId: 'fam-1', generation: 2, expiresInSec: 900 },
            };
          },
        }),
      });

      const [r1, r2, r3] = await Promise.all([
        controller.refreshSession(),
        controller.refreshSession(),
        controller.refreshSession(),
      ]);

      assert.equal(refreshCalls, 1);
      assert.equal(r1.outcome, 'refreshed');
      assert.equal(r2.session?.generation, 2);
      assert.equal(r3.session?.accessToken, 'jwt-gen-2');
      assert.equal(controller.getSession()?.refreshToken, 'rt-gen-2');
    });

    it('should immediately sign out and emit auth:replay-revoked on 401 TOKEN_REUSE_REVOKED', async () => {
      const events: ZeroTrustSessionEvent[] = [];
      const controller = createZeroTrustSessionController({
        initialSession: makeSession(),
        client: makeMockClient({
          rotateRefreshToken: () => Promise.resolve({
            code: 401,
            type: 'Security Violation',
            message: 'Refresh token replay detected; token family revoked.',
            data: { errorCode: BEX_ERROR_CODES.TOKEN_REUSE_REVOKED },
          }),
        }),
        onEvent: (ev) => events.push(ev),
      });

      const result = await controller.refreshSession();
      assert.equal(result.outcome, 'replay-revoked');
      assert.equal(result.errorCode, BEX_ERROR_CODES.TOKEN_REUSE_REVOKED);
      assert.equal(controller.getSession(), null);
      assert.equal(events.some((ev) => ev.type === 'auth:replay-revoked'), true);
    });

    it('should preserve the active session on transient 503, 429, and thrown network failures', async () => {
      const events: ZeroTrustSessionEvent[] = [];
      let call = 0;
      const controller = createZeroTrustSessionController({
        initialSession: makeSession(),
        client: makeMockClient({
          rotateRefreshToken: async () => {
            call += 1;
            if (call === 1) return { code: 503, type: 'ServiceUnavailable', message: 'upstream overloaded' };
            if (call === 2) return { code: 429, type: 'TooManyRequests', message: 'throttled' };
            throw new Error('ECONNRESET');
          },
        }),
        onEvent: (ev) => events.push(ev),
      });

      const r503 = await controller.refreshSession();
      assert.equal(r503.outcome, 'transient-error');
      assert.equal(r503.statusCode, 503);
      assert.equal(controller.getSession()?.accessToken, 'jwt-gen-1');

      const r429 = await controller.refreshSession();
      assert.equal(r429.outcome, 'transient-error');
      assert.equal(r429.statusCode, 429);
      assert.equal(controller.getSession()?.refreshToken, 'rt-gen-1');

      const rNet = await controller.refreshSession();
      assert.equal(rNet.outcome, 'transient-error');
      assert.equal(rNet.statusCode, 0);
      assert.equal(controller.getSession()?.familyId, 'fam-1');
      assert.equal(events.filter((ev) => ev.type === 'auth:refresh-transient-error').length, 3);
    });

    it('should sign out on terminal non-replay 401 refresh failure and when refreshing without a session', async () => {
      const events: ZeroTrustSessionEvent[] = [];
      const controller = createZeroTrustSessionController({
        initialSession: makeSession(),
        client: makeMockClient({
          rotateRefreshToken: () => Promise.resolve({
            code: 401,
            type: 'Unauthorized',
            message: 'Invalid refresh token',
            data: { errorCode: 'INVALID_REFRESH_TOKEN' },
          }),
        }),
        onEvent: (ev) => events.push(ev),
      });

      const terminal = await controller.refreshSession();
      assert.equal(terminal.outcome, 'signed-out');
      assert.equal(controller.getSession(), null);
      assert.equal(events.some((ev) => ev.type === 'auth:signed-out'), true);

      const noSession = await controller.refreshSession();
      assert.equal(noSession.outcome, 'signed-out');
      assert.equal(noSession.statusCode, 401);
    });
  });

  describe('authorizePlayback automatic 401 retry and server-authoritative BEX-* gates', () => {
    it('should retry authorizePlayback once after single-flight 401 refresh and return signed grant', async () => {
      const seenTokens: string[] = [];
      const controller = createZeroTrustSessionController({
        initialSession: makeSession(),
        client: makeMockClient({
          authorizePlayback: async (req) => {
            seenTokens.push(req.accessToken);
            if (req.accessToken === 'jwt-gen-1') {
              return { code: 401, type: 'Unauthorized', message: 'Expired token', data: { errorCode: 'INVALID_ACCESS_TOKEN' } };
            }
            return {
              code: 200,
              type: 'Success',
              message: 'authorized',
              data: {
                leaseId: 'lease-77',
                signedManifestUrl: 'https://cdn.example.com/master.m3u8',
                playbackToken: 'pb-77',
                drmLicenseToken: 'drm-77',
                cloudfrontCookies: { 'CloudFront-Signature': 'sig-77' },
              },
            };
          },
        }),
      });

      const decision = await controller.authorizePlayback({ mediaId: 'ep-77', requiresPremium: true });
      assert.equal(decision.authorized, true);
      assert.equal(decision.leaseId, 'lease-77');
      assert.equal(decision.cloudfrontCookies?.['CloudFront-Signature'], 'sig-77');
      assert.deepEqual(seenTokens, ['jwt-gen-1', 'jwt-gen-2']);
    });

    it('should surface replayRevoked and transient flags cleanly when 401 retry refresh fails', async () => {
      const replayCtrl = createZeroTrustSessionController({
        initialSession: makeSession(),
        client: makeMockClient({
          authorizePlayback: () => Promise.resolve({ code: 401, type: 'Unauthorized', message: 'expired' }),
          rotateRefreshToken: () => Promise.resolve({
            code: 401,
            type: 'Security Violation',
            message: 'replay',
            data: { errorCode: BEX_ERROR_CODES.TOKEN_REUSE_REVOKED },
          }),
        }),
      });

      const replayRes = await replayCtrl.authorizePlayback({ mediaId: 'ep-1' });
      assert.equal(replayRes.authorized, false);
      assert.equal(replayRes.replayRevoked, true);
      assert.equal(replayCtrl.getSession(), null);

      const transientCtrl = createZeroTrustSessionController({
        initialSession: makeSession(),
        client: makeMockClient({
          authorizePlayback: () => Promise.resolve({ code: 401, type: 'Unauthorized', message: 'expired' }),
          rotateRefreshToken: () => Promise.resolve({ code: 503, type: 'ServiceUnavailable', message: 'outage' }),
        }),
      });

      const transientRes = await transientCtrl.authorizePlayback({ mediaId: 'ep-1' });
      assert.equal(transientRes.authorized, false);
      assert.equal(transientRes.transient, true);
      assert.equal(transientCtrl.getSession()?.accessToken, 'jwt-gen-1');
    });

    it('should fail closed without a session and emit playback:bex-blocked on all 4 server BEX-* codes', async () => {
      const events: ZeroTrustSessionEvent[] = [];
      const controller = createZeroTrustSessionController({
        client: makeMockClient(),
        onEvent: (ev) => events.push(ev),
      });

      const unauth = await controller.authorizePlayback({ mediaId: 'ep-1' });
      assert.equal(unauth.authorized, false);
      assert.equal(unauth.statusCode, 401);

      const cases: Array<{ code: number; errorCode: string; expectedCta: string }> = [
        { code: 429, errorCode: BEX_ERROR_CODES.STREAM_LIMIT_REACHED, expectedCta: 'release-other-stream' },
        { code: 403, errorCode: BEX_ERROR_CODES.PREMIUM_REQUIRED, expectedCta: 'upgrade-plan' },
        { code: 403, errorCode: BEX_ERROR_CODES.MATURED_CONTENT, expectedCta: 'enter-maturity-pin' },
        { code: 403, errorCode: BEX_ERROR_CODES.GEO_LOCATION, expectedCta: 'dismiss-geo-notice' },
      ];

      for (const c of cases) {
        const gated = createZeroTrustSessionController({
          initialSession: makeSession(),
          client: makeMockClient({
            authorizePlayback: () => Promise.resolve({
              code: c.code,
              type: 'Business Restriction',
              message: `Denied (${c.errorCode})`,
              data: { errorCode: c.errorCode },
            }),
          }),
          onEvent: (ev) => events.push(ev),
        });

        const res = await gated.authorizePlayback({ mediaId: 'ep-1' });
        assert.equal(res.authorized, false);
        assert.equal(res.gate?.code, c.errorCode);
        assert.equal(res.gate?.ctaAction, c.expectedCta);
      }

      assert.equal(events.filter((ev) => ev.type === 'playback:bex-blocked').length, 4);
    });

    it('should delegate approveDeviceCode, heartbeatLease, releaseLease, setSession, and signOut cleanly', async () => {
      const controller = createZeroTrustSessionController({ client: makeMockClient() });
      controller.setSession(makeSession());
      assert.equal(controller.getSession()?.familyId, 'fam-1');

      const approved = await controller.approveDeviceCode({ userCode: 'ABCD-1234', userId: 'u-1' });
      assert.equal(approved.code, 200);

      const hb = await controller.heartbeatLease('u-1', 'lease-1');
      assert.equal(hb.code, 200);

      const rel = await controller.releaseLease('u-1', 'lease-1');
      assert.equal(rel.code, 200);

      controller.signOut();
      assert.equal(controller.getSession(), null);
    });
  });
});

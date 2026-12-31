import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BEX_ERROR_CODES,
  BEX_GATE_ACTION,
  extractSecurityErrorCode,
  isBexErrorCode,
  isBexGateAction,
  isReplayRevokedEnvelope,
  isTransientAuthStatus,
  mapBexUiGate,
  mapPlayback,
  parseSession,
} from '../bexGateMapper.ts';

describe('bexGateMapper', () => {
  it('should freeze BEX enum objects and validate BEX runtime guards', () => {
    assert.equal(Object.isFrozen(BEX_ERROR_CODES), true);
    assert.equal(Object.isFrozen(BEX_GATE_ACTION), true);
    assert.equal(isBexErrorCode(BEX_ERROR_CODES.STREAM_LIMIT_REACHED), true);
    assert.equal(isBexErrorCode('UNKNOWN_BEX'), false);
    assert.equal(isBexGateAction(BEX_GATE_ACTION.UPGRADE_PLAN), true);
    assert.equal(isBexGateAction(null), false);
  });

  it('should classify replay revocation and transient auth status codes', () => {
    assert.equal(
      isReplayRevokedEnvelope({ code: 401, type: 'Security', message: 'Reused', data: { errorCode: BEX_ERROR_CODES.TOKEN_REUSE_REVOKED } }),
      true,
    );
    assert.equal(extractSecurityErrorCode({ code: 400, type: 'Err', message: 'x', data: { errorCode: 'BAD' } }), 'BAD');
    assert.equal(isTransientAuthStatus(503), true);
    assert.equal(isTransientAuthStatus(429), true);
    assert.equal(isTransientAuthStatus(403), false);
  });

  it('should map BEX-STREAM-LIMIT-REACHED, BEX-MATURED-CONTENT, and 200 grants accurately', () => {
    const limit = mapBexUiGate({
      code: 429,
      type: 'Bex',
      message: 'Concurrent stream limit (2) reached.',
      data: { errorCode: BEX_ERROR_CODES.STREAM_LIMIT_REACHED, activeStreams: 2 },
    });
    assert.equal(limit?.httpStatus, 429);
    assert.equal(limit?.ctaAction, 'release-other-stream');
    assert.equal(limit?.maxConcurrentStreams, 2);

    const mature = mapBexUiGate({
      code: 403,
      type: 'Bex',
      message: 'PIN required',
      data: { errorCode: BEX_ERROR_CODES.MATURED_CONTENT },
    });
    assert.equal(mature?.requiresPin, true);
    assert.equal(mature?.pinLength, 4);

    const ok = mapPlayback({
      code: 200,
      type: 'PlaybackAuthorized',
      message: 'OK',
      data: { leaseId: 'l-1', edgeSignedCookies: { 'Edge-Sig': 'abc' } },
    });
    assert.equal(ok.authorized, true);
    assert.equal(ok.leaseId, 'l-1');
    assert.equal(ok.edgeSignedCookies?.['Edge-Sig'], 'abc');

    const sess = parseSession({ accessToken: 'a', refreshToken: 'r', familyId: 'f', generation: 3 });
    assert.equal(sess?.generation, 3);
    assert.equal(parseSession({ accessToken: 'a' }), null);
  });
});

import {
  extractSecurityErrorCode, isReplayRevokedEnvelope, isTransientAuthStatus, mapPlayback, parseSession,
} from './bexGateMapper.ts';

const readStr = (v: unknown, fb = ''): string => (typeof v === 'string' && v.trim() ? v.trim() : fb);
const readNum = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
import {
  createSecurityPlaneClient, type SecurityPlaneEnvelope, type SecurityPlanePlaybackRequest,
} from './createSecurityPlaneClient.ts';
import {
  ACTIVATION_POLL_STATUS, REFRESH_OUTCOME, SIGN_OUT_REASON, ZERO_TRUST_CONSTANTS, ZERO_TRUST_EVENT,
  isActivationPollStatus, isRefreshOutcome, isSignOutReason, isZeroTrustSessionEventType,
  type ActivationPollResult, type DeviceActivationChallenge, type PlaybackAuthorizationResult,
  type RefreshSessionResult, type SignOutReason, type ZeroTrustSession,
  type ZeroTrustSessionController, type ZeroTrustSessionControllerOptions, type ZeroTrustSessionEvent,
} from './types/zeroTrust.ts';

export {
  ACTIVATION_POLL_STATUS, REFRESH_OUTCOME, SIGN_OUT_REASON, ZERO_TRUST_CONSTANTS, ZERO_TRUST_EVENT,
  isActivationPollStatus, isRefreshOutcome, isSignOutReason, isZeroTrustSessionEventType,
};
export type {
  ActivationPollResult, ActivationPollStatus, DeviceActivationChallenge,
  PlaybackAuthorizationResult, RefreshOutcome, RefreshSessionResult,
  SignOutReason, ZeroTrustSession, ZeroTrustSessionController,
  ZeroTrustSessionControllerOptions, ZeroTrustSessionEvent, ZeroTrustSessionEventType,
} from './types/zeroTrust.ts';

/** Creates a live zero-trust auth & `BEX-*` playback lease controller wired to `OpenClientSecurityPlane`. */
export const createZeroTrustSessionController = (options: ZeroTrustSessionControllerOptions): ZeroTrustSessionController => {
  const { baseUrl: optUrl, env, client: optClient, fetchImpl, onEvent, initialSession, deviceId: defDev, clientClass: defCls } = options ?? {};
  const baseUrl = readStr(optUrl) || readStr(env?.[ZERO_TRUST_CONSTANTS.ENV_SECURITY_PLANE_URL]);
  if (!optClient && !baseUrl) throw new TypeError('Missing baseUrl');

  const client = optClient ?? createSecurityPlaneClient(fetchImpl ? { baseUrl, fetchImpl } : { baseUrl });
  let session: ZeroTrustSession | null = initialSession ? { ...initialSession } : null;
  let pendingRefresh: Promise<RefreshSessionResult> | null = null;

  const emit = (type: ZeroTrustSessionEvent['type'], detail: Record<string, unknown>): void => onEvent?.({ type, detail });
  const commit = (next: ZeroTrustSession): ZeroTrustSession => (emit(ZERO_TRUST_EVENT.SESSION_UPDATED, { familyId: next.familyId, generation: next.generation }), session = next);
  const res = (outcome: RefreshSessionResult['outcome'], s: ZeroTrustSession | null, statusCode: number, errorCode?: string): RefreshSessionResult =>
    ({ outcome, session: s, statusCode, ...(errorCode ? { errorCode } : {}) });
  const signOut = (reason: SignOutReason = SIGN_OUT_REASON.MANUAL): void => {
    const familyId = session?.familyId ?? null;
    session = null;
    emit(reason === SIGN_OUT_REASON.REPLAY_REVOKED ? ZERO_TRUST_EVENT.REPLAY_REVOKED : ZERO_TRUST_EVENT.SIGNED_OUT, { familyId, reason });
  };

  const runRefresh = async (): Promise<RefreshSessionResult> => {
    if (!session) return res(REFRESH_OUTCOME.SIGNED_OUT, null, 401);
    const cur = session;
    let env: SecurityPlaneEnvelope;
    try { env = await client.rotateRefreshToken(cur.familyId, cur.refreshToken); }
    catch (err: unknown) { env = { code: 0, type: ZERO_TRUST_CONSTANTS.HTTP_ERROR_TYPE, message: err instanceof Error ? err.message : 'Network' }; }

    const next = env.code === 200 ? parseSession(env.data, cur) : null;
    if (next) return res(REFRESH_OUTCOME.REFRESHED, commit(next), 200);

    const errCode = extractSecurityErrorCode(env) ?? undefined;
    if (isReplayRevokedEnvelope(env)) { signOut(SIGN_OUT_REASON.REPLAY_REVOKED); return res(REFRESH_OUTCOME.REPLAY_REVOKED, null, 401, errCode); }
    if (isTransientAuthStatus(env.code)) { emit(ZERO_TRUST_EVENT.REFRESH_TRANSIENT_ERROR, { statusCode: env.code, message: env.message }); return res(REFRESH_OUTCOME.TRANSIENT_ERROR, cur, env.code); }
    signOut();
    return res(REFRESH_OUTCOME.SIGNED_OUT, null, env.code, errCode);
  };

  const refreshSession = (): Promise<RefreshSessionResult> => (pendingRefresh ??= runRefresh().finally(() => { pendingRefresh = null; }));

  return {
    async startDeviceActivation(
      deviceId = readStr(defDev, ZERO_TRUST_CONSTANTS.DEFAULT_DEVICE_ID),
      clientClass = readStr(defCls, ZERO_TRUST_CONSTANTS.DEFAULT_CLIENT_CLASS),
    ): Promise<DeviceActivationChallenge> {
      const env = await client.startDeviceAuth(deviceId, clientClass), d = env.data ?? {};
      const deviceCode = readStr(d['deviceCode']), userCode = readStr(d['userCode']);
      if (env.code >= 400 || !deviceCode || !userCode) throw new Error(env.message || 'Activation failed');
      const verificationUri = readStr(d['verificationUri'], `${baseUrl}/activate`);
      return {
        deviceCode, userCode, verificationUri,
        verificationUriComplete: readStr(d['verificationUriComplete'], `${verificationUri}?user_code=${encodeURIComponent(userCode)}`),
        intervalSec: readNum(d['intervalSec'], 5), expiresAtEpochSec: readNum(d['expiresAtEpochSec'], 0),
      };
    },
    approveDeviceCode: client.approveDeviceCode,
    async pollActivationToken(deviceCode: string): Promise<ActivationPollResult> {
      const env = await client.exchangeDeviceCode(deviceCode), next = env.code === 200 ? parseSession(env.data) : null;
      if (next) return { status: ACTIVATION_POLL_STATUS.APPROVED, session: commit(next) };
      const code = extractSecurityErrorCode(env) ?? env.type;
      return env.code === 428 || /pending/i.test(code) ? { status: ACTIVATION_POLL_STATUS.PENDING } : { status: env.code === 403 || code === ZERO_TRUST_CONSTANTS.ACCESS_DENIED_CODE ? ACTIVATION_POLL_STATUS.DENIED : ACTIVATION_POLL_STATUS.EXPIRED, message: env.message };
    },
    refreshSession,
    async authorizePlayback(request: Omit<SecurityPlanePlaybackRequest, 'accessToken'>): Promise<PlaybackAuthorizationResult> {
      const deny = (statusCode: number, message: string, extra?: Partial<PlaybackAuthorizationResult>): PlaybackAuthorizationResult => ({ authorized: false, statusCode, message, ...extra });
      if (!session) return deny(401, 'Session required');

      const auth = (accessToken: string) => client.authorizePlayback({ ...request, accessToken });
      let env = await auth(session.accessToken);
      if (env.code === 401) {
        const { outcome: o, session: s, statusCode: sc, errorCode: ec } = await refreshSession();
        if (o !== REFRESH_OUTCOME.REFRESHED || !s) return deny(sc, ec || 'Refresh failed', { replayRevoked: o === REFRESH_OUTCOME.REPLAY_REVOKED, transient: o === REFRESH_OUTCOME.TRANSIENT_ERROR });
        env = await auth(s.accessToken);
      }

      const result = mapPlayback(env);
      if (result.gate) emit(ZERO_TRUST_EVENT.BEX_BLOCKED, { ...result.gate });
      return result;
    },

    heartbeatLease: client.heartbeatLease,
    releaseLease: client.releaseLease,
    getSession: () => session,
    setSession: (next: ZeroTrustSession | null) => { session = next && { ...next }; },
    signOut,
  };
};

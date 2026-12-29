import {
  extractSecurityErrorCode, isReplayRevokedEnvelope, isTransientAuthStatus, mapPlayback, parseSession, readNum, readStr,
} from './bexGateMapper.ts';
import {
  createSecurityPlaneClient, type SecurityPlaneApproveRequest, type SecurityPlaneEnvelope, type SecurityPlanePlaybackRequest,
} from './createSecurityPlaneClient.ts';
import type {
  ActivationPollResult, DeviceActivationChallenge, PlaybackAuthorizationResult, RefreshSessionResult,
  ZeroTrustSession, ZeroTrustSessionController, ZeroTrustSessionControllerOptions, ZeroTrustSessionEvent,
} from './types/index.ts';

export type {
  ZeroTrustSession, DeviceActivationChallenge, ActivationPollResult, RefreshSessionResult,
  PlaybackAuthorizationResult, ZeroTrustSessionEvent, ZeroTrustSessionControllerOptions,
  ZeroTrustSessionController
} from './types/zeroTrust.ts';

/** Creates a live zero-trust auth & `BEX-*` playback lease controller wired to `OpenClientSecurityPlane`. */
export const createZeroTrustSessionController = (options: ZeroTrustSessionControllerOptions): ZeroTrustSessionController => {
  const baseUrl = readStr(options?.baseUrl) || readStr(options?.env?.['SECURITY_PLANE_URL']);
  if (!options?.client && !baseUrl) throw new TypeError('baseUrl or client required.');

  const client = options.client ?? createSecurityPlaneClient({
    baseUrl,
    ...(options.fetchImpl !== undefined ? { fetchImpl: options.fetchImpl } : {}),
  });
  let session: ZeroTrustSession | null = options.initialSession ? { ...options.initialSession } : null;
  let pendingRefresh: Promise<RefreshSessionResult> | null = null;

  const emit = (type: ZeroTrustSessionEvent['type'], detail: Record<string, unknown>): void => {
    options.onEvent?.({ type, detail });
  };

  const commit = (next: ZeroTrustSession): ZeroTrustSession => {
    session = next;
    emit('auth:session-updated', { familyId: next.familyId, generation: next.generation });
    return next;
  };

  const res = (
    outcome: RefreshSessionResult['outcome'],
    s: ZeroTrustSession | null,
    statusCode: number,
    errorCode?: string,
  ): RefreshSessionResult => ({ outcome, session: s, statusCode, ...(errorCode ? { errorCode } : {}) });

  const signOut = (reason = 'manual'): void => {
    const familyId = session?.familyId ?? null;
    session = null;
    emit(reason === 'replay-revoked' ? 'auth:replay-revoked' : 'auth:signed-out', { familyId, reason });
  };

  const runRefresh = async (): Promise<RefreshSessionResult> => {
    if (!session) return res('signed-out', null, 401);
    const cur = session;

    let env: SecurityPlaneEnvelope;
    try {
      env = await client.rotateRefreshToken(cur.familyId, cur.refreshToken);
    } catch (err: unknown) {
      env = { code: 0, type: 'HttpError', message: err instanceof Error ? err.message : 'Network error' };
    }

    const next = env.code === 200 ? parseSession(env.data, cur) : null;
    if (next) return res('refreshed', commit(next), 200);

    const errCode = extractSecurityErrorCode(env) ?? undefined;
    if (isReplayRevokedEnvelope(env)) {
      signOut('replay-revoked');
      return res('replay-revoked', null, 401, errCode);
    }

    if (isTransientAuthStatus(env.code)) {
      emit('auth:refresh-transient-error', { statusCode: env.code, message: env.message });
      return res('transient-error', cur, env.code);
    }

    signOut('terminal-4xx');
    return res('signed-out', null, env.code, errCode);
  };

  const refreshSession = (): Promise<RefreshSessionResult> => {
    return (pendingRefresh ??= runRefresh().finally(() => { pendingRefresh = null; }));
  };

  return {
    async startDeviceActivation(
      deviceId = readStr(options.deviceId, 'openclient-tv'),
      clientClass = readStr(options.clientClass, 'smart-tv'),
    ): Promise<DeviceActivationChallenge> {
      const env = await client.startDeviceAuth(deviceId, clientClass);
      const d = env.data ?? {};
      const deviceCode = readStr(d['deviceCode']);
      const userCode = readStr(d['userCode']);
      if (env.code >= 400 || !deviceCode || !userCode) throw new Error(env.message || 'Activation failed.');

      const verificationUri = readStr(d['verificationUri'], `${baseUrl}/activate`);
      return {
        deviceCode, userCode, verificationUri,
        verificationUriComplete: readStr(d['verificationUriComplete'], `${verificationUri}?user_code=${encodeURIComponent(userCode)}`),
        intervalSec: readNum(d['intervalSec'], 5), expiresAtEpochSec: readNum(d['expiresAtEpochSec'], 0),
      };
    },

    approveDeviceCode: (r: SecurityPlaneApproveRequest) => client.approveDeviceCode(r),

    async pollActivationToken(deviceCode: string): Promise<ActivationPollResult> {
      const env = await client.exchangeDeviceCode(deviceCode);
      const next = env.code === 200 ? parseSession(env.data) : null;
      if (next) return { status: 'approved', session: commit(next) };

      const code = extractSecurityErrorCode(env) ?? env.type;
      if (env.code === 428 || /pending/i.test(code)) return { status: 'pending' };
      return { status: env.code === 403 || code === 'ACCESS_DENIED' ? 'denied' : 'expired', message: env.message };
    },

    refreshSession,

    async authorizePlayback(request: Omit<SecurityPlanePlaybackRequest, 'accessToken'>): Promise<PlaybackAuthorizationResult> {
      const deny = (statusCode: number, message: string, extra?: Partial<PlaybackAuthorizationResult>): PlaybackAuthorizationResult =>
        ({ authorized: false, statusCode, message, ...extra });
      if (!session) return deny(401, 'Session required.');

      let env = await client.authorizePlayback({ ...request, accessToken: session.accessToken });
      if (env.code === 401) {
        const rot = await refreshSession();
        if (rot.outcome !== 'refreshed' || !rot.session) {
          return deny(rot.statusCode, rot.errorCode || 'Refresh failed.', { replayRevoked: rot.outcome === 'replay-revoked', transient: rot.outcome === 'transient-error' });
        }
        env = await client.authorizePlayback({ ...request, accessToken: rot.session.accessToken });
      }

      const result = mapPlayback(env);
      if (result.gate) emit('playback:bex-blocked', { ...result.gate });
      return result;
    },

    heartbeatLease: (u: string, l: string) => client.heartbeatLease(u, l),
    releaseLease: (u: string, l: string) => client.releaseLease(u, l),
    getSession: () => session,
    setSession: (next: ZeroTrustSession | null) => { session = next ? { ...next } : null; },
    signOut,
  };
};

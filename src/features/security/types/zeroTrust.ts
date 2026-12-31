import type {
  PlaybackAuthorizationResult as BasePlaybackAuthorizationResult,
  SecurityPlaneApproveRequest,
  SecurityPlaneClient,
  SecurityPlaneEnvelope,
  SecurityPlanePlaybackRequest,
  ZeroTrustSession,
} from '@openwebclient/app-kit/security';

export type { ZeroTrustSession };

/** RFC 8628 Smart TV QR activation challenge returned by `/v1/device-auth/start`. */
export interface DeviceActivationChallenge {
  readonly deviceCode: string;
  readonly userCode: string;
  readonly verificationUri: string;
  readonly verificationUriComplete: string;
  readonly intervalSec: number;
  readonly expiresAtEpochSec: number;
}

/** Canonical RFC 8628 device-activation poll statuses. */
export const ACTIVATION_POLL_STATUS = /*#__PURE__*/ Object.freeze({
  APPROVED: 'approved', PENDING: 'pending', DENIED: 'denied', EXPIRED: 'expired',
} as const);
export type ActivationPollStatus = (typeof ACTIVATION_POLL_STATUS)[keyof typeof ACTIVATION_POLL_STATUS];

/** Canonical single-flight refresh rotation outcomes. */
export const REFRESH_OUTCOME = /*#__PURE__*/ Object.freeze({
  REFRESHED: 'refreshed', REPLAY_REVOKED: 'replay-revoked',
  SIGNED_OUT: 'signed-out', TRANSIENT_ERROR: 'transient-error',
} as const);
export type RefreshOutcome = (typeof REFRESH_OUTCOME)[keyof typeof REFRESH_OUTCOME];

/** Canonical zero-trust session controller lifecycle event types. */
export const ZERO_TRUST_EVENT = /*#__PURE__*/ Object.freeze({
  SESSION_UPDATED: 'auth:session-updated', REPLAY_REVOKED: 'auth:replay-revoked',
  SIGNED_OUT: 'auth:signed-out', REFRESH_TRANSIENT_ERROR: 'auth:refresh-transient-error',
  BEX_BLOCKED: 'playback:bex-blocked',
} as const);
export type ZeroTrustSessionEventType = (typeof ZERO_TRUST_EVENT)[keyof typeof ZERO_TRUST_EVENT];

/** Canonical explicit sign-out reasons. */
export const SIGN_OUT_REASON = /*#__PURE__*/ Object.freeze({
  MANUAL: 'manual', REPLAY_REVOKED: 'replay-revoked',
} as const);
export type SignOutReason = (typeof SIGN_OUT_REASON)[keyof typeof SIGN_OUT_REASON];

/** Canonical Security Plane env key, error types, and device defaults. */
export const ZERO_TRUST_CONSTANTS = /*#__PURE__*/ Object.freeze({
  ENV_SECURITY_PLANE_URL: 'SECURITY_PLANE_URL',
  HTTP_ERROR_TYPE: 'HttpError',
  ACCESS_DENIED_CODE: 'ACCESS_DENIED',
  DEFAULT_DEVICE_ID: 'openclient-tv',
  DEFAULT_CLIENT_CLASS: 'smart-tv',
} as const);

const enumGuard = <T extends string>(obj: Record<string, T>) =>
  (v: unknown): v is T => typeof v === 'string' && (Object.values(obj) as readonly string[]).includes(v);

export const isActivationPollStatus = /*#__PURE__*/ enumGuard(ACTIVATION_POLL_STATUS);
export const isRefreshOutcome = /*#__PURE__*/ enumGuard(REFRESH_OUTCOME);
export const isZeroTrustSessionEventType = /*#__PURE__*/ enumGuard(ZERO_TRUST_EVENT);
export const isSignOutReason = /*#__PURE__*/ enumGuard(SIGN_OUT_REASON);

/** Result of polling `/v1/device-auth/token` for an RFC 8628 device activation. */
export type ActivationPollResult =
  | { readonly status: typeof ACTIVATION_POLL_STATUS.APPROVED; readonly session: ZeroTrustSession }
  | { readonly status: typeof ACTIVATION_POLL_STATUS.PENDING }
  | { readonly status: typeof ACTIVATION_POLL_STATUS.DENIED | typeof ACTIVATION_POLL_STATUS.EXPIRED; readonly message: string };

/** Outcome of single-flight `/v1/tokens/refresh` rotation. */
export interface RefreshSessionResult {
  readonly outcome: RefreshOutcome;
  readonly session: ZeroTrustSession | null;
  readonly statusCode: number;
  readonly errorCode?: string;
}

/** Server-signed playback authorization result and optional `BEX-*` UI gate. */
export interface PlaybackAuthorizationResult extends BasePlaybackAuthorizationResult {
  readonly replayRevoked?: boolean;
  readonly transient?: boolean;
}

/** Structured lifecycle event emitted by the zero-trust session controller. */
export interface ZeroTrustSessionEvent {
  readonly type: ZeroTrustSessionEventType;
  readonly detail: Readonly<Record<string, unknown>>;
}

/** Configuration options for `createZeroTrustSessionController`. */
export interface ZeroTrustSessionControllerOptions {
  readonly baseUrl?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly client?: SecurityPlaneClient;
  readonly fetchImpl?: typeof fetch;
  readonly deviceId?: string;
  readonly clientClass?: string;
  readonly initialSession?: ZeroTrustSession | null;
  readonly onEvent?: (event: ZeroTrustSessionEvent) => void;
}

/** Live zero-trust auth, RFC 8628 QR activation, single-flight refresh, and `BEX-*` lease controller. */
export interface ZeroTrustSessionController {
  startDeviceActivation(deviceId?: string, clientClass?: string): Promise<DeviceActivationChallenge>;
  approveDeviceCode(request: SecurityPlaneApproveRequest): Promise<SecurityPlaneEnvelope>;
  pollActivationToken(deviceCode: string): Promise<ActivationPollResult>;
  refreshSession(): Promise<RefreshSessionResult>;
  authorizePlayback(request: Omit<SecurityPlanePlaybackRequest, 'accessToken'>): Promise<PlaybackAuthorizationResult>;
  heartbeatLease(userId: string, leaseId: string): Promise<SecurityPlaneEnvelope>;
  releaseLease(userId: string, leaseId: string): Promise<SecurityPlaneEnvelope>;
  getSession(): ZeroTrustSession | null;
  setSession(session: ZeroTrustSession | null): void;
  signOut(reason?: SignOutReason): void;
}

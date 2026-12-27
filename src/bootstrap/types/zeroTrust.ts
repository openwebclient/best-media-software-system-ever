import type { BexUiGateState } from '../bexGateMapper.ts';
import type {
  SecurityPlaneApproveRequest,
  SecurityPlaneClient,
  SecurityPlaneEnvelope,
  SecurityPlanePlaybackRequest,
} from '../createSecurityPlaneClient.ts';

/** Active zero-trust token pair and rotating refresh family state. */
export interface ZeroTrustSession {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly familyId: string;
  readonly generation: number;
  readonly expiresInSec: number;
}

/** RFC 8628 Smart TV QR activation challenge returned by `/v1/device-auth/start`. */
export interface DeviceActivationChallenge {
  readonly deviceCode: string;
  readonly userCode: string;
  readonly verificationUri: string;
  readonly verificationUriComplete: string;
  readonly intervalSec: number;
  readonly expiresAtEpochSec: number;
}

/** Result of polling `/v1/device-auth/token` for an RFC 8628 device activation. */
export type ActivationPollResult =
  | { readonly status: 'approved'; readonly session: ZeroTrustSession }
  | { readonly status: 'pending' }
  | { readonly status: 'denied' | 'expired'; readonly message: string };

/** Outcome of single-flight `/v1/tokens/refresh` rotation. */
export interface RefreshSessionResult {
  readonly outcome: 'refreshed' | 'replay-revoked' | 'signed-out' | 'transient-error';
  readonly session: ZeroTrustSession | null;
  readonly statusCode: number;
  readonly errorCode?: string;
}

/** Server-signed playback authorization result and optional `BEX-*` UI gate. */
export interface PlaybackAuthorizationResult {
  readonly authorized: boolean;
  readonly statusCode: number;
  readonly leaseId?: string;
  readonly signedManifestUrl?: string;
  readonly playbackToken?: string;
  readonly drmLicenseToken?: string;
  /** Provider-agnostic signed CDN edge cookies for gated media segments. */
  readonly edgeSignedCookies?: Readonly<Record<string, string>>;
  /** @deprecated Prefer `edgeSignedCookies` (retained for backwards compatibility). */
  readonly cloudfrontCookies?: Readonly<Record<string, string>>;
  readonly gate?: BexUiGateState;
  readonly replayRevoked?: boolean;
  readonly transient?: boolean;
  readonly message: string;
}

/** Structured lifecycle event emitted by the zero-trust session controller. */
export interface ZeroTrustSessionEvent {
  readonly type:
    | 'auth:session-updated'
    | 'auth:replay-revoked'
    | 'auth:signed-out'
    | 'auth:refresh-transient-error'
    | 'playback:bex-blocked';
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
  signOut(reason?: string): void;
}

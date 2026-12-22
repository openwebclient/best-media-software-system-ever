import type { SecurityPlaneEnvelope } from './createSecurityPlaneClient.ts';
import type { PlaybackAuthorizationResult, ZeroTrustSession } from './zeroTrustTypes.ts';

/** Canonical Security Plane business-restriction and replay-revocation error codes. */
export const BEX_ERROR_CODES = Object.freeze({
  STREAM_LIMIT_REACHED: 'BEX-STREAM-LIMIT-REACHED',
  PREMIUM_REQUIRED: 'BEX-PREMIUM-REQUIRED',
  MATURED_CONTENT: 'BEX-MATURED-CONTENT',
  GEO_LOCATION: 'BEX-GEO-LOCATION',
  TOKEN_REUSE_REVOKED: 'TOKEN_REUSE_REVOKED',
} as const);

/** Union of server-enforced playback entitlement `BEX-*` restriction codes. */
export type BexErrorCode =
  | typeof BEX_ERROR_CODES.STREAM_LIMIT_REACHED
  | typeof BEX_ERROR_CODES.PREMIUM_REQUIRED
  | typeof BEX_ERROR_CODES.MATURED_CONTENT
  | typeof BEX_ERROR_CODES.GEO_LOCATION;

/** Structured UI remediation action identifier associated with a server `BEX-*` gate. */
export type BexGateAction =
  | 'release-other-stream'
  | 'upgrade-plan'
  | 'enter-maturity-pin'
  | 'dismiss-geo-notice';

/** UI-ready playback restriction state mapped directly from a server `BEX-*` response. */
export interface BexUiGateState {
  readonly blocked: true;
  readonly code: BexErrorCode;
  readonly httpStatus: 403 | 429;
  readonly title: string;
  readonly message: string;
  readonly ctaAction: BexGateAction;
  readonly ctaLabel: string;
  readonly requiresPin?: boolean;
  readonly pinLength?: number;
  readonly activeStreams?: number;
  readonly maxConcurrentStreams?: number;
}

type GateRow = readonly [403 | 429, string, BexGateAction, string, number?];

const BEX_TABLE: Readonly<Record<BexErrorCode, GateRow>> = {
  'BEX-STREAM-LIMIT-REACHED': [429, 'Stream Limit Reached', 'release-other-stream', 'Release Stream'],
  'BEX-PREMIUM-REQUIRED': [403, 'Premium Required', 'upgrade-plan', 'Upgrade Plan'],
  'BEX-MATURED-CONTENT': [403, 'Maturity PIN Required', 'enter-maturity-pin', 'Enter PIN', 4],
  'BEX-GEO-LOCATION': [403, 'Region Restricted', 'dismiss-geo-notice', 'Region Info'],
};

/** Reads a trimmed non-empty string field or returns `fb`. */
export const readStr = (v: unknown, fb = ''): string => (typeof v === 'string' && v.trim() ? v.trim() : fb);

/** Reads a finite number field or returns `fb`. */
export const readNum = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

/** Extracts the structured `data.errorCode` string from a Security Plane envelope. */
export function extractSecurityErrorCode(env: SecurityPlaneEnvelope | null | undefined): string | null {
  return readStr(env?.data?.['errorCode']) || null;
}

/** Returns `true` when an auth envelope signals OAuth 2.1 refresh-token replay revocation. */
export function isReplayRevokedEnvelope(env: SecurityPlaneEnvelope | null | undefined): boolean {
  return env?.code === 401 && extractSecurityErrorCode(env) === BEX_ERROR_CODES.TOKEN_REUSE_REVOKED;
}

/** Returns `true` for transient network/upstream auth statuses that must preserve the active session. */
export function isTransientAuthStatus(code: number): boolean {
  return code === 0 || code === 408 || code === 429 || code >= 500;
}

/** Maps a Security Plane `BEX-*` error envelope into a frozen UI gate descriptor (`null` for non-BEX responses). */
export function mapBexUiGate(env: SecurityPlaneEnvelope | null | undefined): BexUiGateState | null {
  const raw = extractSecurityErrorCode(env);
  if (!raw || !(raw in BEX_TABLE)) return null;

  const code = raw as BexErrorCode;
  const [httpStatus, title, ctaAction, ctaLabel, pinLength] = BEX_TABLE[code];
  const message = env?.message?.trim() || title;
  const isLimit = code === BEX_ERROR_CODES.STREAM_LIMIT_REACHED;
  const max = isLimit ? readNum(env?.data?.['maxConcurrentStreams'], Number(/\((\d+)\)/.exec(message)?.[1] ?? -1)) : -1;
  const active = isLimit ? readNum(env?.data?.['activeStreams'], max) : -1;

  return Object.freeze({
    blocked: true,
    code,
    httpStatus,
    title,
    message,
    ctaAction,
    ctaLabel,
    ...(pinLength ? { requiresPin: true, pinLength } : {}),
    ...(active >= 0 ? { activeStreams: Math.floor(active) } : {}),
    ...(max >= 0 ? { maxConcurrentStreams: Math.floor(max) } : {}),
  });
}

/** Parses a token-pair payload from `/v1/device-auth/token` or `/v1/tokens/refresh`. */
export function parseSession(
  data: Record<string, unknown> | undefined,
  prev?: ZeroTrustSession | null,
): ZeroTrustSession | null {
  const accessToken = readStr(data?.['accessToken'], prev?.accessToken ?? '');
  const refreshToken = readStr(data?.['refreshToken']);
  const familyId = readStr(data?.['familyId'], prev?.familyId ?? '');
  if (!accessToken || !refreshToken || !familyId) return null;

  return {
    accessToken,
    refreshToken,
    familyId,
    generation: readNum(data?.['generation'], (prev?.generation ?? 0) + 1),
    expiresInSec: readNum(data?.['expiresInSec'], prev?.expiresInSec ?? 900),
  };
}

/** Maps a `/v1/playback/authorize` HTTP envelope into a structured grant or `BEX-*` gate result. */
export function mapPlayback(env: SecurityPlaneEnvelope): PlaybackAuthorizationResult {
  if (env.code === 200) {
    const d = env.data ?? {};
    const opt = (k: string): string | undefined => readStr(d[k]) || undefined;
    const rawCookies = d['edgeSignedCookies'] ?? d['cloudfrontCookies'];
    const parsedCookies =
      typeof rawCookies === 'object' && rawCookies !== null ? (rawCookies as Record<string, string>) : undefined;

    return {
      authorized: true,
      statusCode: 200,
      message: env.message,
      leaseId: opt('leaseId'),
      signedManifestUrl: opt('signedManifestUrl'),
      playbackToken: opt('playbackToken'),
      drmLicenseToken: opt('drmLicenseToken'),
      edgeSignedCookies: parsedCookies,
      cloudfrontCookies: parsedCookies,
    };
  }

  const gate = mapBexUiGate(env);
  return { authorized: false, statusCode: env.code, ...(gate ? { gate } : {}), message: gate?.message || env.message || 'Denied.' };
}

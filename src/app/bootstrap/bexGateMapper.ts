export {
  BEX_ERROR_CODES,
  extractSecurityErrorCode,
  isReplayRevokedEnvelope,
  isTransientAuthStatus,
  mapBexUiGate,
  mapPlaybackAuthorization,
  mapPlaybackAuthorization as mapPlayback,
  parseZeroTrustSession,
  parseZeroTrustSession as parseSession,
  type BexErrorCode,
  type BexGateAction,
  type BexUiGateState,
} from '@openwebclient/app-kit/security';

/** Reads a trimmed non-empty string field or returns `fb`. */
export const readStr = (v: unknown, fb = ''): string => (typeof v === 'string' && v.trim() ? v.trim() : fb);

/** Reads a finite number field or returns `fb`. */
export const readNum = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb);

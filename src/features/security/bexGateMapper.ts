import {
  BEX_ERROR_CODES, extractSecurityErrorCode, isReplayRevokedEnvelope, isTransientAuthStatus,
  mapBexUiGate, mapPlaybackAuthorization as mapPlayback, parseZeroTrustSession as parseSession,
  type BexErrorCode, type BexGateAction,
} from '@openwebclient/app-kit/security';

export {
  BEX_ERROR_CODES, extractSecurityErrorCode, isReplayRevokedEnvelope, isTransientAuthStatus,
  mapBexUiGate, mapPlayback, parseSession,
  type BexErrorCode, type BexGateAction,
};

/** Canonical UI remediation actions for server `BEX-*` playback gates. */
export const BEX_GATE_ACTION = /*#__PURE__*/ Object.freeze({
  RELEASE_OTHER_STREAM: 'release-other-stream',
  UPGRADE_PLAN: 'upgrade-plan',
  ENTER_MATURITY_PIN: 'enter-maturity-pin',
  DISMISS_GEO_NOTICE: 'dismiss-geo-notice',
} as const satisfies Record<string, BexGateAction>);

/** Runtime guard for `BexErrorCode` values. */
export const isBexErrorCode = (v: unknown): v is BexErrorCode =>
  typeof v === 'string' && (Object.values(BEX_ERROR_CODES) as readonly string[]).includes(v);
/** Runtime guard for `BexGateAction` values. */
export const isBexGateAction = (v: unknown): v is BexGateAction =>
  typeof v === 'string' && (Object.values(BEX_GATE_ACTION) as readonly string[]).includes(v);

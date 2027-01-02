import type { ComplianceGateKind } from '@openwebclient/core';

/** Canonical compliance gate kind discriminants aligned with `@openwebclient/core` `ComplianceGateKind`. */
export const COMPOSER_COMPLIANCE_GATE_KIND = Object.freeze({
  FORCE_UPDATE: 'force-update',
  SESSION_EXPIRED: 'session-expired',
  TOS: 'tos',
  ONBOARDING: 'onboarding',
} as const satisfies Record<string, ComplianceGateKind>);

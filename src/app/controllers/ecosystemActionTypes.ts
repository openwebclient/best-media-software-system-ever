/** Canonical SyncPlay action discriminants dispatched by `sbc-syncplay-action`. */
export const SYNCPLAY_ACTION = Object.freeze({
  CREATE: 'create',
  JOIN: 'join',
  LEAVE: 'leave',
  PLAY: 'play',
  PAUSE: 'pause',
} as const);

/** Derived union of SyncPlay action discriminants. */
export type SyncPlayAction = (typeof SYNCPLAY_ACTION)[keyof typeof SYNCPLAY_ACTION];

const SYNCPLAY_ACTION_SET: ReadonlySet<string> = new Set(Object.values(SYNCPLAY_ACTION));

/** Runtime type guard for `SyncPlayAction`. */
export const isSyncPlayAction = (value: unknown): value is SyncPlayAction =>
  typeof value === 'string' && SYNCPLAY_ACTION_SET.has(value);

/** Canonical profile management action discriminants dispatched by `sbc-profile-manage`. */
export const PROFILE_MANAGE_ACTION = Object.freeze({
  SELECT: 'select',
  CREATE: 'create',
  REMOVE: 'remove',
} as const);

/** Derived union of profile management action discriminants. */
export type ProfileManageAction = (typeof PROFILE_MANAGE_ACTION)[keyof typeof PROFILE_MANAGE_ACTION];

const PROFILE_MANAGE_ACTION_SET: ReadonlySet<string> = new Set(Object.values(PROFILE_MANAGE_ACTION));

/** Runtime type guard for `ProfileManageAction`. */
export const isProfileManageAction = (value: unknown): value is ProfileManageAction =>
  typeof value === 'string' && PROFILE_MANAGE_ACTION_SET.has(value);

/** Canonical compliance action discriminants dispatched by `sbc-compliance-action`. */
export const COMPLIANCE_ACTION = Object.freeze({
  ACCEPT_TOS: 'accept-tos',
  REAUTHENTICATE: 'reauthenticate',
  SIGN_OUT: 'sign-out',
  EXIT_APP: 'exit-app',
} as const);

/** Derived union of compliance action discriminants. */
export type ComplianceAction = (typeof COMPLIANCE_ACTION)[keyof typeof COMPLIANCE_ACTION];

const COMPLIANCE_ACTION_SET: ReadonlySet<string> = new Set(Object.values(COMPLIANCE_ACTION));

/** Runtime type guard for `ComplianceAction`. */
export const isComplianceAction = (value: unknown): value is ComplianceAction =>
  typeof value === 'string' && COMPLIANCE_ACTION_SET.has(value);

/** Canonical profile customize action discriminants dispatched by `sbc-profile-customize`. */
export const PROFILE_CUSTOMIZE_ACTION = Object.freeze({
  DELETE: 'delete',
  DOWNGRADE_PRUNE: 'downgrade-prune',
  WELCOME_COMPLETE: 'welcome-complete',
} as const);

/** Derived union of profile customize action discriminants. */
export type ProfileCustomizeAction = (typeof PROFILE_CUSTOMIZE_ACTION)[keyof typeof PROFILE_CUSTOMIZE_ACTION];

const PROFILE_CUSTOMIZE_ACTION_SET: ReadonlySet<string> = new Set(Object.values(PROFILE_CUSTOMIZE_ACTION));

/** Runtime type guard for `ProfileCustomizeAction`. */
export const isProfileCustomizeAction = (value: unknown): value is ProfileCustomizeAction =>
  typeof value === 'string' && PROFILE_CUSTOMIZE_ACTION_SET.has(value);

/** Canonical download action discriminants dispatched by `sbc-download-action`. */
export const DOWNLOAD_ACTION = Object.freeze({
  REMOVE: 'remove',
} as const);

/** Derived union of download action discriminants. */
export type DownloadAction = (typeof DOWNLOAD_ACTION)[keyof typeof DOWNLOAD_ACTION];

const DOWNLOAD_ACTION_SET: ReadonlySet<string> = new Set(Object.values(DOWNLOAD_ACTION));

/** Runtime type guard for `DownloadAction`. */
export const isDownloadAction = (value: unknown): value is DownloadAction =>
  typeof value === 'string' && DOWNLOAD_ACTION_SET.has(value);

/** Canonical cast action discriminants dispatched by `sbc-cast-action`. */
export const CAST_ACTION = Object.freeze({
  SELECT: 'select',
  COMMAND: 'command',
} as const);

/** Derived union of cast action discriminants. */
export type CastAction = (typeof CAST_ACTION)[keyof typeof CAST_ACTION];

const CAST_ACTION_SET: ReadonlySet<string> = new Set(Object.values(CAST_ACTION));

/** Runtime type guard for `CastAction`. */
export const isCastAction = (value: unknown): value is CastAction =>
  typeof value === 'string' && CAST_ACTION_SET.has(value);

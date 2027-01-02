/** Canonical reactive store action names dispatched across composer modules. */
export const STORE_ACTIONS = Object.freeze({
  NOTIFICATION_PUSH: 'NOTIFICATION/PUSH',
  STATE_PATCH: 'STATE/PATCH',
  PROFILE_SELECT: 'PROFILE/SELECT',
  AUTH_SET_SESSION: 'AUTH/SET_SESSION',
  HISTORY_CLEAR: 'HISTORY/CLEAR',
} as const);

/** Derived union of canonical composer reactive store action names. */
export type StoreAction = (typeof STORE_ACTIONS)[keyof typeof STORE_ACTIONS];

const STORE_ACTION_SET: ReadonlySet<string> = new Set(Object.values(STORE_ACTIONS));

/** Runtime type guard for `StoreAction`. */
export const isStoreAction = (value: unknown): value is StoreAction =>
  typeof value === 'string' && STORE_ACTION_SET.has(value);

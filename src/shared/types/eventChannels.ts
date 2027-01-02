/** Canonical composer application event bus channel names. */
export const APP_EVENTS = Object.freeze({
  APP_BOOT_STAGE: 'app:boot-stage',
  APP_READY: 'app:ready',
} as const);

/** Derived union of canonical composer application event bus channels. */
export type AppEvent = (typeof APP_EVENTS)[keyof typeof APP_EVENTS];

const APP_EVENT_SET: ReadonlySet<string> = new Set(Object.values(APP_EVENTS));

/** Runtime type guard for `AppEvent`. */
export const isAppEvent = (value: unknown): value is AppEvent =>
  typeof value === 'string' && APP_EVENT_SET.has(value);

/** Canonical telemetry event names emitted by composer controllers and views. */
export const TELEMETRY_EVENTS = Object.freeze({
  PROFILE_SELECT: 'profile:select',
  PROFILE_UPSERT: 'profile:upsert',
  PROFILE_REMOVE: 'profile:remove',
  PROFILE_PIN_VERIFY: 'profile:pin_verify',
  PROFILE_CUSTOMIZE: 'profile:customize',
  AUTH_LOGIN_ATTEMPT: 'auth:login_attempt',
  AUTH_LOGIN_SUCCESS: 'auth:login_success',
  AUTH_LOGIN_FAILURE: 'auth:login_failure',
  PAYWALL_PLAN_SELECT: 'paywall:plan_select',
  PRIVACY_CLEAR_WATCH_HISTORY: 'privacy:clear_watch_history',
  PRIVACY_CLEAR_SEARCH_HISTORY: 'privacy:clear_search_history',
  PRIVACY_DO_NOT_SELL: 'privacy:do_not_sell',
  LIVETV_TUNE: 'livetv:tune',
  LIVETV_TUNE_FAILED: 'livetv:tune_failed',
  LIVETV_RECORD_FAILED: 'livetv:record_failed',
  LIVETV_COUNTDOWN_BACK: 'livetv:countdown_back',
  SYNCPLAY_CREATE: 'syncplay:create',
  SYNCPLAY_JOIN: 'syncplay:join',
  SYNCPLAY_LEAVE: 'syncplay:leave',
  SYNCPLAY_COMMAND: 'syncplay:command',
  AUDIO_COMMAND: 'audio:command',
  DOWNLOADS_REMOVE: 'downloads:remove',
  CAST_SELECT: 'cast:select',
  CAST_COMMAND: 'cast:command',
  COMPLIANCE_ACTION: 'compliance:action',
  ONBOARDING_ACTION: 'onboarding:action',
  BILLING_IAP_CHECKOUT: 'billing:iap_checkout',
  BILLING_IAP_RESTORE: 'billing:iap_restore',
  CALENDAR_ACTION: 'calendar:action',
  CATALOG_FILTER: 'catalog:filter',
  TRAILER_PREVIEW: 'trailer:preview',
  LISTS_ACTION: 'lists:action',
  COMMUNITY_ACTION: 'community:action',
  ACCOUNT_MIGRATION: 'account:migration',
} as const);

/** Derived union of canonical telemetry event names. */
export type TelemetryEvent = (typeof TELEMETRY_EVENTS)[keyof typeof TELEMETRY_EVENTS];

const TELEMETRY_EVENT_SET: ReadonlySet<string> = new Set(Object.values(TELEMETRY_EVENTS));

/** Runtime type guard for `TelemetryEvent`. */
export const isTelemetryEvent = (value: unknown): value is TelemetryEvent =>
  typeof value === 'string' && TELEMETRY_EVENT_SET.has(value);

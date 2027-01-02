/** Canonical `sbc-*` custom element tag names queried by composer event controllers. */
export const CONTROLLER_DOM_TAG = Object.freeze({
  ADMIN_DASHBOARD: 'sbc-admin-dashboard',
  LIVE_COUNTDOWN: 'sbc-live-countdown',
  LIVE_TV_GUIDE: 'sbc-live-tv-guide',
  METADATA_EDITOR: 'sbc-metadata-editor',
  PAYWALL_PLANS: 'sbc-paywall-plans',
  SERVER_ADMIN_CONSOLE: 'sbc-server-admin-console',
  SERVER_SWITCHER: 'sbc-server-switcher',
} as const);

/** Canonical DOM attribute names matched by controller feedback runners. */
export const CONTROLLER_DOM_ATTR = Object.freeze({
  DATA_ACTION: 'data-action',
  DATA_OP: 'data-op',
  DATA_PROGRAM: 'data-program',
} as const);

/** Canonical DOM CSS selectors targeted by controller action feedback runners. */
export const CONTROLLER_DOM_SELECTOR = Object.freeze({
  BUTTON_ACTION_IDENTIFY: `button[${CONTROLLER_DOM_ATTR.DATA_ACTION}="identify"]`,
  BUTTON_ACTION_RECORD: `button[${CONTROLLER_DOM_ATTR.DATA_ACTION}="record"]`,
  BUTTON_ACTION_REFRESH_LIBRARY: `button[${CONTROLLER_DOM_ATTR.DATA_ACTION}="refresh-library"]`,
  BUTTON_ACTION_REFRESH_IMAGES: `button[${CONTROLLER_DOM_ATTR.DATA_ACTION}="refresh-images"]`,
  BUTTON_ACTION_RESTORE: `button[${CONTROLLER_DOM_ATTR.DATA_ACTION}="restore"]`,
  BUTTON_ACTION_TUNE: `button[${CONTROLLER_DOM_ATTR.DATA_ACTION}="tune"]`,
  BUTTON_OP_REFRESH_LIBRARY: `button[${CONTROLLER_DOM_ATTR.DATA_OP}="refresh-library"]`,
  BUTTON_SUBMIT: 'button[type="submit"]',
} as const);

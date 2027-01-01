import { LIVE_CHAT_ROLE } from './types.ts';

/** Canonical frozen defaults for the live chat engine and WebSocket frame parser. */
export const LIVE_CHAT_DEFAULTS = Object.freeze({
  CHAT_ROLE: LIVE_CHAT_ROLE.VIEWER,
  USER_ID: 'viewer-local',
  MAX_CHAT_MESSAGES: 150,
  PRESENCE_INTERVAL_MS: 5_000,
});

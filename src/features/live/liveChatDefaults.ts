import type { LiveChatRole } from './types.ts';

const DEFAULT_CHAT_ROLE: LiveChatRole = 'viewer';

/** Canonical frozen defaults for the live chat engine and WebSocket frame parser. */
export const LIVE_CHAT_DEFAULTS = Object.freeze({
  CHAT_ROLE: DEFAULT_CHAT_ROLE,
  USER_ID: 'viewer-local',
  MAX_CHAT_MESSAGES: 150,
  PRESENCE_INTERVAL_MS: 5_000,
});

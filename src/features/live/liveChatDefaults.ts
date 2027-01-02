import { LIVE_CHAT_ROLE } from './types.ts';

/** Canonical frozen defaults for the live chat engine and WebSocket frame parser. */
export const LIVE_CHAT_DEFAULTS = Object.freeze({
  CHAT_ROLE: LIVE_CHAT_ROLE.VIEWER,
  USER_ID: 'viewer-local',
  MAX_CHAT_MESSAGES: 150,
  PRESENCE_INTERVAL_MS: 5_000,
});

/** Canonical WebSocket DOM event names bound by live chat protocol sessions. */
export const LIVE_CHAT_SOCKET_EVENT = Object.freeze({
  OPEN: 'open',
  MESSAGE: 'message',
  CLOSE: 'close',
  ERROR: 'error',
} as const);

/** Derived union of WebSocket DOM event names bound by live chat protocol sessions. */
export type LiveChatSocketEvent = (typeof LIVE_CHAT_SOCKET_EVENT)[keyof typeof LIVE_CHAT_SOCKET_EVENT];

const LIVE_CHAT_SOCKET_EVENT_SET: ReadonlySet<string> = new Set(Object.values(LIVE_CHAT_SOCKET_EVENT));

/** Runtime type guard for `LiveChatSocketEvent`. */
export const isLiveChatSocketEvent = (value: unknown): value is LiveChatSocketEvent =>
  typeof value === 'string' && LIVE_CHAT_SOCKET_EVENT_SET.has(value);

/** Canonical field names on live chat error frames. */
export const LIVE_CHAT_ERROR_FRAME_FIELD = Object.freeze({
  CODE: 'code',
  MESSAGE: 'message',
} as const);

/** Derived union of field names on live chat error frames. */
export type LiveChatErrorFrameField = (typeof LIVE_CHAT_ERROR_FRAME_FIELD)[keyof typeof LIVE_CHAT_ERROR_FRAME_FIELD];

const LIVE_CHAT_ERROR_FRAME_FIELD_SET: ReadonlySet<string> = new Set(Object.values(LIVE_CHAT_ERROR_FRAME_FIELD));

/** Runtime type guard for `LiveChatErrorFrameField`. */
export const isLiveChatErrorFrameField = (value: unknown): value is LiveChatErrorFrameField =>
  typeof value === 'string' && LIVE_CHAT_ERROR_FRAME_FIELD_SET.has(value);

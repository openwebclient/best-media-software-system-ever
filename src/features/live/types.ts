/** Canonical live chat participant role discriminants. */
export const LIVE_CHAT_ROLE = Object.freeze({
  BROADCASTER: 'broadcaster',
  MOD: 'mod',
  SUB: 'sub',
  VIEWER: 'viewer',
} as const);

/** Role badge assigned to a live chat participant. */
export type LiveChatRole = (typeof LIVE_CHAT_ROLE)[keyof typeof LIVE_CHAT_ROLE];

const LIVE_CHAT_ROLE_SET: ReadonlySet<string> = new Set(Object.values(LIVE_CHAT_ROLE));

/** Runtime type guard for `LiveChatRole`. */
export const isLiveChatRole = (value: unknown): value is LiveChatRole =>
  typeof value === 'string' && LIVE_CHAT_ROLE_SET.has(value);

/** Single immutable chat message stored in the bounded live chat ring buffer. */
export interface LiveChatMessage {
  readonly id: string;
  readonly userId: string;
  readonly username: string;
  readonly text: string;
  readonly role: LiveChatRole;
  readonly timestampMs: number;
}

/** Point-in-time viewer presence count snapshot for a live channel. */
export interface LivePresenceSnapshot {
  readonly channelId: string;
  readonly viewerCount: number;
  readonly updatedAtMs: number;
}

/** Canonical live chat wire frame type discriminants. */
export const LIVE_CHAT_FRAME_TYPE = Object.freeze({
  CHAT: 'chat',
  DELETE: 'delete',
  TIMEOUT: 'timeout',
  PRESENCE: 'presence',
  ERROR: 'error',
} as const);

/** Derived union of live chat wire frame type discriminants. */
export type LiveChatFrameType = (typeof LIVE_CHAT_FRAME_TYPE)[keyof typeof LIVE_CHAT_FRAME_TYPE];

const LIVE_CHAT_FRAME_TYPE_SET: ReadonlySet<string> = new Set(Object.values(LIVE_CHAT_FRAME_TYPE));

/** Runtime type guard for `LiveChatFrameType`. */
export const isLiveChatFrameType = (value: unknown): value is LiveChatFrameType =>
  typeof value === 'string' && LIVE_CHAT_FRAME_TYPE_SET.has(value);

/** Discriminated wire frame received from a live chat WebSocket server or injected in tests. */
export type LiveChatServerFrame =
  | { readonly type: typeof LIVE_CHAT_FRAME_TYPE.CHAT; readonly message: LiveChatMessage }
  | { readonly type: typeof LIVE_CHAT_FRAME_TYPE.DELETE; readonly messageId: string }
  | { readonly type: typeof LIVE_CHAT_FRAME_TYPE.TIMEOUT; readonly userId: string; readonly durationSec: number; readonly expiresAtMs?: number }
  | { readonly type: typeof LIVE_CHAT_FRAME_TYPE.PRESENCE; readonly viewerCount: number; readonly updatedAtMs?: number }
  | { readonly type: typeof LIVE_CHAT_FRAME_TYPE.ERROR; readonly code: string; readonly message: string };

/** Minimal WebSocket-compatible transport handle for browser, Node, and test double injection. */
export interface LiveChatSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: string, listener: (event: { readonly data?: unknown }) => void): void;
  removeEventListener(type: string, listener: (event: { readonly data?: unknown }) => void): void;
}

/** Immutable snapshot of live chat buffer, moderation state, and viewer presence. */
export interface LiveChatState {
  readonly connected: boolean;
  readonly channelId: string;
  readonly messages: readonly LiveChatMessage[];
  readonly droppedCount: number;
  readonly viewerCount: number;
  readonly slowModeSec: number;
  readonly lastPresenceAtMs: number;
  readonly activeTimeouts: Readonly<Record<string, number>>;
}

/** Outcome returned synchronously when attempting to send a chat message. */
export interface LiveChatSendResult {
  readonly accepted: boolean;
  readonly reason?: 'destroyed' | 'empty' | 'slow_mode' | 'timed_out';
  readonly retryAfterMs?: number;
  readonly message?: LiveChatMessage;
}

/** Configuration contract for `createLiveChatEngine`. */
export interface LiveChatEngineOptions {
  readonly channelId: string;
  readonly endpointUrl?: string;
  readonly authToken?: string;
  readonly userId?: string;
  readonly username?: string;
  readonly role?: LiveChatRole;
  readonly maxMessages?: number;
  readonly slowModeSec?: number;
  readonly presenceIntervalMs?: number;
  readonly createSocket?: (url: string) => LiveChatSocketLike;
  readonly now?: () => number;
}

/** Zero-framework live chat, moderation, and viewer-presence engine contract. */
export interface LiveChatEngine {
  connect(): void;
  disconnect(): void;
  sendMessage(text: string): LiveChatSendResult;
  receiveFrame(frame: LiveChatServerFrame | string): void;
  deleteMessage(id: string): boolean;
  timeoutUser(userId: string, durationSec: number): number;
  setSlowMode(seconds: number): void;
  updatePresence(viewerCount: number): LivePresenceSnapshot;
  getState(): LiveChatState;
  subscribe(listener: (state: LiveChatState) => void): () => void;
  destroy(): void;
}

/** Raid handoff target metadata emitted when a broadcaster transitions viewers to another channel. */
export interface LiveChannelRaidHandoff {
  readonly targetChannelId: string;
  readonly targetTitle?: string;
  readonly targetPlaybackUrl?: string;
  readonly triggeredAtMs: number;
}

/** Immutable channel header, live-edge lag, follow/notify, and raid handoff state. */
export interface LiveChannelState {
  readonly channelId: string;
  readonly title: string;
  readonly isLive: boolean;
  readonly viewerCount: number;
  readonly startedAtMs: number | null;
  readonly uptimeLabel: string;
  readonly following: boolean;
  readonly notificationsEnabled: boolean;
  readonly liveEdgeSec: number;
  readonly playheadSec: number;
  readonly liveEdgeLagSec: number;
  readonly atLiveEdge: boolean;
  readonly playbackUrl: string | null;
  readonly raidTarget: LiveChannelRaidHandoff | null;
}

/** Input contract for constructing an authenticated Amazon IVS low-latency playback URL. */
export interface IvsPlaybackTokenOptions {
  readonly playbackUrl: string;
  readonly signedToken?: string;
}

/** Configuration contract for `createLiveChannelController`. */
export interface LiveChannelControllerOptions {
  readonly channelId: string;
  readonly title?: string;
  readonly isLive?: boolean;
  readonly viewerCount?: number;
  readonly startedAtMs?: number | null;
  readonly following?: boolean;
  readonly notificationsEnabled?: boolean;
  readonly liveEdgeThresholdSec?: number;
  readonly playbackUrl?: string | null;
  readonly onSeekToLiveEdge?: (liveEdgeSec: number) => void;
  readonly now?: () => number;
}

/** Controller managing live channel status, uptime, live-edge lag recovery, and raid handoffs. */
export interface LiveChannelController {
  getState(): LiveChannelState;
  setLiveStatus(isLive: boolean, startedAtMs?: number | null): LiveChannelState;
  setViewerCount(viewerCount: number): LiveChannelState;
  toggleFollow(): boolean;
  toggleNotifications(): boolean;
  updatePlaybackPosition(playheadSec: number, liveEdgeSec: number): number;
  computeLiveEdgeLagSec(): number;
  jumpToLiveEdge(): number;
  triggerRaid(targetChannel: string | Omit<LiveChannelRaidHandoff, 'triggeredAtMs'>): LiveChannelState;
  subscribe(listener: (state: LiveChannelState) => void): () => void;
  destroy(): void;
}

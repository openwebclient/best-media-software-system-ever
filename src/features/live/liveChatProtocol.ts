import { isLiveChatRole, LIVE_CHAT_FRAME_TYPE, type LiveChatRole, type LiveChatServerFrame, type LiveChatSocketLike } from './types.ts';
import { isRecord, readOptNumber, readOptString, safeJsonParse } from '#utils';
import { LIVE_CHAT_DEFAULTS, LIVE_CHAT_ERROR_FRAME_FIELD, LIVE_CHAT_SOCKET_EVENT } from './liveChatDefaults.ts';

/** Clamps a finite numeric value to a non-negative integer (`0` when non-finite/negative). */
export const toNonNegInt = (n: unknown): number =>
  (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);

/** Builds a WebSocket room URL with `channel` and optional `token` query params. */
export const buildChatSocketUrl = (endpointUrl: string, channelId: string, authToken?: string): string => {
  const url = new URL(endpointUrl);
  if (!url.searchParams.has('channel')) url.searchParams.set('channel', channelId);
  const tok = authToken?.trim();
  if (tok && !url.searchParams.has('token')) url.searchParams.set('token', tok);
  return url.toString();
};

/** Safely parses a raw JSON string or frame object into a typed `LiveChatServerFrame`. */
export const parseLiveChatServerFrame = (input: LiveChatServerFrame | string): LiveChatServerFrame | null => {
  const raw: unknown = typeof input === 'string' ? safeJsonParse(input) : input;
  if (!isRecord(raw) || typeof raw['type'] !== 'string') return null;
  const t = raw['type'];

  if (t === LIVE_CHAT_FRAME_TYPE.CHAT && isRecord(raw['message'])) {
    const m = raw['message'], id = readOptString(m, 'id'), userId = readOptString(m, 'userId'), text = readOptString(m, 'text');
    if (id === undefined || userId === undefined || text === undefined) return null;
    const role: LiveChatRole = isLiveChatRole(m['role']) ? m['role'] : LIVE_CHAT_DEFAULTS.CHAT_ROLE;
    return { type: LIVE_CHAT_FRAME_TYPE.CHAT, message: { id, userId, username: readOptString(m, 'username')?.trim() || userId, text, role, timestampMs: readOptNumber(m, 'timestampMs') ?? Date.now() } };
  }
  const messageId = readOptString(raw, 'messageId');
  if (t === LIVE_CHAT_FRAME_TYPE.DELETE && messageId !== undefined) return { type: LIVE_CHAT_FRAME_TYPE.DELETE, messageId };

  const userId = readOptString(raw, 'userId'), durationSec = readOptNumber(raw, 'durationSec');
  if (t === LIVE_CHAT_FRAME_TYPE.TIMEOUT && userId !== undefined && durationSec !== undefined) {
    const expiresAtMs = readOptNumber(raw, 'expiresAtMs');
    return { type: LIVE_CHAT_FRAME_TYPE.TIMEOUT, userId, durationSec, ...(expiresAtMs !== undefined ? { expiresAtMs } : {}) };
  }

  const viewerCount = readOptNumber(raw, 'viewerCount');
  if (t === LIVE_CHAT_FRAME_TYPE.PRESENCE && viewerCount !== undefined) {
    const updatedAtMs = readOptNumber(raw, 'updatedAtMs');
    return { type: LIVE_CHAT_FRAME_TYPE.PRESENCE, viewerCount: toNonNegInt(viewerCount), ...(updatedAtMs !== undefined ? { updatedAtMs } : {}) };
  }

  const code = readOptString(raw, LIVE_CHAT_ERROR_FRAME_FIELD.CODE), message = readOptString(raw, LIVE_CHAT_ERROR_FRAME_FIELD.MESSAGE);
  return t === LIVE_CHAT_FRAME_TYPE.ERROR && code !== undefined && message !== undefined ? { type: LIVE_CHAT_FRAME_TYPE.ERROR, code, message } : null;
};

/** Opens a leak-free WebSocket + heartbeat session with deterministic teardown. */
export const openChatSocketSession = (opts: {
  url: string; channelId: string; userId: string; presenceIntervalMs: number;
  createSocket?: (url: string) => LiveChatSocketLike; now: () => number;
  onOpen: () => void; onClose: () => void; onMessage: (raw: string) => void;
}): { send: (payload: Record<string, unknown>) => void; close: () => void; isOpen: () => boolean } => {
  const sock = (opts.createSocket ?? ((u: string): LiveChatSocketLike => {
    if (typeof WebSocket !== 'function') throw new Error('WebSocket unavailable');
    return new WebSocket(u);
  }))(opts.url);

  let open = false, timer: ReturnType<typeof setInterval> | null = null;
  const stop = (): void => { if (timer !== null) { clearInterval(timer); timer = null; } };
  const send = (p: Record<string, unknown>): void => { if (sock.readyState === 1) sock.send(JSON.stringify(p)); };
  const onOpen = (): void => {
    open = true; stop();
    if (opts.presenceIntervalMs > 0) timer = setInterval(() => send({ type: 'heartbeat', channelId: opts.channelId, userId: opts.userId, timestampMs: opts.now() }), opts.presenceIntervalMs);
    opts.onOpen();
  };

  const onClose = (): void => { open = false; stop(); opts.onClose(); };
  const evs: ReadonlyArray<readonly [string, (e: { readonly data?: unknown }) => void]> = [
    [LIVE_CHAT_SOCKET_EVENT.OPEN, onOpen], [LIVE_CHAT_SOCKET_EVENT.MESSAGE, (e) => { if (typeof e.data === 'string') opts.onMessage(e.data); }],
    [LIVE_CHAT_SOCKET_EVENT.CLOSE, onClose], [LIVE_CHAT_SOCKET_EVENT.ERROR, () => { if (sock.readyState !== 1) onClose(); }],
  ];

  for (const [ev, fn] of evs) sock.addEventListener(ev, fn);
  if (sock.readyState === 1) onOpen();

  return {
    send, isOpen: () => open,
    close: () => {
      open = false; stop();
      for (const [ev, fn] of evs) sock.removeEventListener(ev, fn);
      sock.close(1000, 'client_disconnect');
    },
  };
};

import type {
  LiveChatMessage,
  LiveChatRole,
  LiveChatServerFrame,
  LiveChatSocketLike,
} from './types.ts';

const VALID_ROLES = new Set<LiveChatRole>(['broadcaster', 'mod', 'sub', 'viewer']);

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** Builds a WebSocket room URL with `channel` and optional `token` query params. */
export function buildChatSocketUrl(endpointUrl: string, channelId: string, authToken?: string): string {
  const url = new URL(endpointUrl);

  if (!url.searchParams.has('channel')) url.searchParams.set('channel', channelId);
  const tok = authToken?.trim();
  if (tok && !url.searchParams.has('token')) url.searchParams.set('token', tok);

  return url.toString();
}

/** Safely parses a raw JSON string or frame object into a typed `LiveChatServerFrame`. */
export function parseLiveChatServerFrame(input: LiveChatServerFrame | string): LiveChatServerFrame | null {
  let raw: unknown = input;
  if (typeof input === 'string') {
    try { raw = JSON.parse(input); } catch { return null; }
  }
  if (!isObj(raw) || typeof raw.type !== 'string') return null;

  if (raw.type === 'chat' && isObj(raw.message)) {
    const m = raw.message;
    if (typeof m.id !== 'string' || typeof m.userId !== 'string' || typeof m.text !== 'string') return null;

    const role: LiveChatRole = typeof m.role === 'string' && VALID_ROLES.has(m.role as LiveChatRole) ? (m.role as LiveChatRole) : 'viewer';
    const message: LiveChatMessage = {
      id: m.id,
      userId: m.userId,
      username: typeof m.username === 'string' && m.username.trim() ? m.username : m.userId,
      text: m.text,
      role,
      timestampMs: typeof m.timestampMs === 'number' && Number.isFinite(m.timestampMs) ? m.timestampMs : Date.now(),
    };

    return { type: 'chat', message };
  }

  if (raw.type === 'delete' && typeof raw.messageId === 'string') {
    return { type: 'delete', messageId: raw.messageId };
  }

  if (raw.type === 'timeout' && typeof raw.userId === 'string' && typeof raw.durationSec === 'number') {
    return { type: 'timeout', userId: raw.userId, durationSec: raw.durationSec, expiresAtMs: typeof raw.expiresAtMs === 'number' ? raw.expiresAtMs : undefined };
  }

  if (raw.type === 'presence' && typeof raw.viewerCount === 'number' && Number.isFinite(raw.viewerCount)) {
    return { type: 'presence', viewerCount: Math.max(0, Math.floor(raw.viewerCount)), updatedAtMs: typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : undefined };
  }

  if (raw.type === 'error' && typeof raw.code === 'string' && typeof raw.message === 'string') {
    return { type: 'error', code: raw.code, message: raw.message };
  }

  return null;
}

/** Opens a leak-free WebSocket + heartbeat session with deterministic teardown. */
export function openChatSocketSession(opts: {
  url: string;
  channelId: string;
  userId: string;
  presenceIntervalMs: number;
  createSocket?: (url: string) => LiveChatSocketLike;
  now: () => number;
  onOpen: () => void;
  onClose: () => void;
  onMessage: (raw: string) => void;
}): { send: (payload: Record<string, unknown>) => void; close: () => void; isOpen: () => boolean } {
  const ctor = opts.createSocket ?? ((u: string): LiveChatSocketLike => {
    if (typeof WebSocket !== 'function') throw new Error('Global WebSocket unavailable; inject createSocket.');
    return new WebSocket(u);
  });

  const sock = ctor(opts.url);
  let open = false;
  let timer: ReturnType<typeof setInterval> | null = null;

  const stopTimer = (): void => {
    if (timer !== null) { clearInterval(timer); timer = null; }
  };

  const send = (payload: Record<string, unknown>): void => {
    if (sock.readyState === 1) sock.send(JSON.stringify(payload));
  };

  const handleOpen = (): void => {
    open = true;
    stopTimer();
    if (opts.presenceIntervalMs > 0) {
      timer = setInterval(() => send({ type: 'heartbeat', channelId: opts.channelId, userId: opts.userId, timestampMs: opts.now() }), opts.presenceIntervalMs);
    }
    opts.onOpen();
  };

  const handleMsg = (e: { readonly data?: unknown }): void => {
    if (typeof e.data === 'string') opts.onMessage(e.data);
  };

  const handleClose = (): void => {
    open = false;
    stopTimer();
    opts.onClose();
  };

  const handleErr = (): void => {
    if (sock.readyState !== 1) handleClose();
  };

  sock.addEventListener('open', handleOpen);
  sock.addEventListener('message', handleMsg);
  sock.addEventListener('close', handleClose);
  sock.addEventListener('error', handleErr);
  if (sock.readyState === 1) handleOpen();

  return {
    send,
    isOpen: () => open,
    close: () => {
      open = false;
      stopTimer();

      sock.removeEventListener('open', handleOpen);
      sock.removeEventListener('message', handleMsg);
      sock.removeEventListener('close', handleClose);
      sock.removeEventListener('error', handleErr);
      sock.close(1000, 'client_disconnect');
    },
  };
}

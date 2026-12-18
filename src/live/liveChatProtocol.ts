import type { LiveChatMessage, LiveChatRole, LiveChatServerFrame, LiveChatSocketLike } from './types.ts';

const ROLES = new Set<LiveChatRole>(['broadcaster', 'mod', 'sub', 'viewer']);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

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
  if (typeof input === 'string') { try { raw = JSON.parse(input); } catch { return null; } }
  if (!isObj(raw) || typeof raw.type !== 'string') return null;

  if (raw.type === 'chat' && isObj(raw.message)) {
    const m = raw.message;
    if (typeof m.id !== 'string' || typeof m.userId !== 'string' || typeof m.text !== 'string') return null;
    const role: LiveChatRole = typeof m.role === 'string' && ROLES.has(m.role as LiveChatRole) ? (m.role as LiveChatRole) : 'viewer';
    const message: LiveChatMessage = {
      id: m.id, userId: m.userId, username: typeof m.username === 'string' && m.username.trim() ? m.username : m.userId,
      text: m.text, role, timestampMs: typeof m.timestampMs === 'number' && Number.isFinite(m.timestampMs) ? m.timestampMs : Date.now(),
    };
    return { type: 'chat', message };
  }

  if (raw.type === 'delete' && typeof raw.messageId === 'string') return { type: 'delete', messageId: raw.messageId };
  if (raw.type === 'timeout' && typeof raw.userId === 'string' && typeof raw.durationSec === 'number') {
    return { type: 'timeout', userId: raw.userId, durationSec: raw.durationSec, expiresAtMs: typeof raw.expiresAtMs === 'number' ? raw.expiresAtMs : undefined };
  }

  if (raw.type === 'presence' && typeof raw.viewerCount === 'number' && Number.isFinite(raw.viewerCount)) {
    return { type: 'presence', viewerCount: Math.max(0, Math.floor(raw.viewerCount)), updatedAtMs: typeof raw.updatedAtMs === 'number' ? raw.updatedAtMs : undefined };
  }
  if (raw.type === 'error' && typeof raw.code === 'string' && typeof raw.message === 'string') return { type: 'error', code: raw.code, message: raw.message };
  return null;
}

/** Opens a leak-free WebSocket + heartbeat session with deterministic teardown. */
export function openChatSocketSession(opts: {
  url: string; channelId: string; userId: string; presenceIntervalMs: number;
  createSocket?: (url: string) => LiveChatSocketLike; now: () => number;
  onOpen: () => void; onClose: () => void; onMessage: (raw: string) => void;
}): { send: (payload: Record<string, unknown>) => void; close: () => void; isOpen: () => boolean } {
  const sock = (opts.createSocket ?? ((u: string): LiveChatSocketLike => {
    if (typeof WebSocket !== 'function') throw new Error('Global WebSocket unavailable; inject createSocket.');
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
    ['open', onOpen], ['message', (e) => { if (typeof e.data === 'string') opts.onMessage(e.data); }],
    ['close', onClose], ['error', () => { if (sock.readyState !== 1) onClose(); }],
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
}

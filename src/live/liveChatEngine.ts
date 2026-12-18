import { buildChatSocketUrl, openChatSocketSession, parseLiveChatServerFrame } from './liveChatProtocol.ts';
import type {
  LiveChatEngine, LiveChatEngineOptions, LiveChatMessage,
  LiveChatServerFrame, LiveChatSendResult, LiveChatState, LivePresenceSnapshot,
} from './types.ts';

/** Default hard cap on retained live chat messages to bound Smart TV heap usage. */
export const DEFAULT_MAX_CHAT_MESSAGES = 150;

/** Default viewer-presence heartbeat cadence in milliseconds (5 seconds). */
export const DEFAULT_PRESENCE_INTERVAL_MS = 5_000;

/** Creates a zero-framework real-time live chat, moderation, and viewer-presence engine. */
export function createLiveChatEngine(options: LiveChatEngineOptions): LiveChatEngine {
  const channelId = options.channelId.trim();
  if (!channelId) throw new Error('channelId is required.');

  const cap = Math.max(1, Math.floor(options.maxMessages ?? DEFAULT_MAX_CHAT_MESSAGES));
  const presenceMs = Math.max(0, Math.floor(options.presenceIntervalMs ?? DEFAULT_PRESENCE_INTERVAL_MS));
  const userId = options.userId?.trim() || 'viewer-local', username = options.username?.trim() || userId;
  const role = options.role ?? 'viewer', now = options.now ?? (() => Date.now());

  const messages: LiveChatMessage[] = [], timeouts = new Map<string, number>(), listeners = new Set<(state: LiveChatState) => void>();
  let session: ReturnType<typeof openChatSocketSession> | null = null, destroyed = false, droppedCount = 0, viewerCount = 0;
  let slowModeSec = Math.max(0, options.slowModeSec ?? 0), lastPresenceAtMs = 0, lastSentAtMs = -Infinity, seq = 0;

  const activeTimeouts = (t: number): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const [uid, exp] of timeouts) { if (exp > t) out[uid] = exp; else timeouts.delete(uid); }
    return out;
  };

  const getState = (): LiveChatState => ({
    connected: session?.isOpen() ?? false, channelId, messages: [...messages], droppedCount,
    viewerCount, slowModeSec, lastPresenceAtMs, activeTimeouts: activeTimeouts(now()),
  });

  const emit = (): void => { if (!destroyed) { const snap = getState(); for (const fn of listeners) fn(snap); } };

  const pushMsg = (m: LiveChatMessage): void => {
    if (messages.some((x) => x.id === m.id)) return;
    messages.push(m);

    if (messages.length > cap) {
      const overflow = messages.length - cap;
      messages.splice(0, overflow);
      droppedCount += overflow;
    }
  };

  const purgeUser = (uid: string, exp: number): void => {
    timeouts.set(uid, exp);
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]?.userId === uid) messages.splice(i, 1);
    }
  };

  const updatePresence = (count: number, ts?: number): LivePresenceSnapshot => {
    viewerCount = Math.max(0, Math.floor(Number.isFinite(count) ? count : 0));
    lastPresenceAtMs = ts ?? now();
    emit();
    return { channelId, viewerCount, updatedAtMs: lastPresenceAtMs };
  };

  const receiveFrame = (frame: LiveChatServerFrame | string): void => {
    if (destroyed) return;
    const p = parseLiveChatServerFrame(frame);
    if (!p) return;

    if (p.type === 'chat') { pushMsg(p.message); emit(); return; }
    if (p.type === 'delete') { const i = messages.findIndex((m) => m.id === p.messageId); if (i !== -1) { messages.splice(i, 1); emit(); } return; }
    if (p.type === 'timeout') { purgeUser(p.userId, p.expiresAtMs ?? now() + Math.max(1, p.durationSec) * 1000); emit(); return; }
    if (p.type === 'presence') updatePresence(p.viewerCount, p.updatedAtMs);
  };

  const sendMessage = (text: string): LiveChatSendResult => {
    if (destroyed) return { accepted: false, reason: 'destroyed' };
    const trimmed = text.trim();
    if (!trimmed) return { accepted: false, reason: 'empty' };

    const t = now();
    const exp = activeTimeouts(t)[userId];
    if (exp !== undefined) return { accepted: false, reason: 'timed_out', retryAfterMs: exp - t };

    const slowMs = slowModeSec * 1000;
    if (role !== 'broadcaster' && role !== 'mod' && slowMs > 0 && t - lastSentAtMs < slowMs) {
      return { accepted: false, reason: 'slow_mode', retryAfterMs: slowMs - (t - lastSentAtMs) };
    }

    seq += 1;
    lastSentAtMs = t;
    const message: LiveChatMessage = { id: `${channelId}-${t}-${seq}`, userId, username, text: trimmed, role, timestampMs: t };

    pushMsg(message);
    session?.send({ type: 'chat', channelId, message });
    emit();
    return { accepted: true, message };
  };

  return {
    connect: () => {
      if (destroyed || !options.endpointUrl) return;
      if (session) { session.close(); session = null; }
      session = openChatSocketSession({
        url: buildChatSocketUrl(options.endpointUrl, channelId, options.authToken),
        channelId, userId, presenceIntervalMs: presenceMs, createSocket: options.createSocket, now,
        onOpen: emit, onClose: emit, onMessage: receiveFrame,
      });
    },
    disconnect: () => { if (!session) return; session.close(); session = null; emit(); },
    sendMessage,
    receiveFrame,
    deleteMessage: (id: string) => {
      if (destroyed) return false;
      const i = messages.findIndex((m) => m.id === id);
      if (i === -1) return false;

      messages.splice(i, 1);
      session?.send({ type: 'delete', channelId, messageId: id });
      emit();
      return true;
    },
    timeoutUser: (uid: string, durationSec: number) => {
      const sec = Math.max(1, Math.floor(durationSec));
      const exp = now() + sec * 1000;
      if (destroyed) return exp;

      purgeUser(uid, exp);
      session?.send({ type: 'timeout', channelId, userId: uid, durationSec: sec, expiresAtMs: exp });
      emit();
      return exp;
    },
    setSlowMode: (s: number) => { slowModeSec = Math.max(0, s); emit(); },
    updatePresence: (n: number) => updatePresence(n),
    getState,
    subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    destroy: () => { destroyed = true; session?.close(); session = null; listeners.clear(); messages.length = 0; timeouts.clear(); },
  };
}

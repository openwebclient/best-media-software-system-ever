import { buildChatSocketUrl, openChatSocketSession, parseLiveChatServerFrame, toNonNegInt } from './liveChatProtocol.ts';
import { LIVE_CHAT_DEFAULTS } from './liveChatDefaults.ts';
import {
  LIVE_CHAT_FRAME_TYPE,
  type LiveChatEngine, type LiveChatEngineOptions, type LiveChatMessage,
  type LiveChatServerFrame, type LiveChatSendResult, type LiveChatState, type LivePresenceSnapshot,
} from './types.ts';

/** Default hard cap on retained live chat messages to bound Smart TV heap usage. */
export const DEFAULT_MAX_CHAT_MESSAGES = LIVE_CHAT_DEFAULTS.MAX_CHAT_MESSAGES;


/** Creates a zero-framework real-time live chat, moderation, and viewer-presence engine. */
export const createLiveChatEngine = (options: LiveChatEngineOptions): LiveChatEngine => {
  const channelId = options.channelId.trim();
  if (!channelId) throw new Error('channelId required');

  const cap = Math.max(1, Math.floor(options.maxMessages ?? DEFAULT_MAX_CHAT_MESSAGES));
  const presenceMs = toNonNegInt(options.presenceIntervalMs ?? LIVE_CHAT_DEFAULTS.PRESENCE_INTERVAL_MS);
  const userId = options.userId?.trim() || LIVE_CHAT_DEFAULTS.USER_ID;
  const username = options.username?.trim() || userId;
  const role = options.role ?? LIVE_CHAT_DEFAULTS.CHAT_ROLE;
  const now = options.now ?? (() => Date.now());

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
  const emit = (): void => { if (!destroyed) { const s = getState(); for (const fn of listeners) fn(s); } };

  const pushMsg = (m: LiveChatMessage): void => {
    if (messages.some((x) => x.id === m.id)) return;
    messages.push(m);
    if (messages.length > cap) { const ov = messages.length - cap; messages.splice(0, ov); droppedCount += ov; }
  };

  const purgeUser = (uid: string, exp: number): void => {
    timeouts.set(uid, exp);
    for (let i = messages.length - 1; i >= 0; i -= 1) if (messages[i]?.userId === uid) messages.splice(i, 1);
  };

  const updatePresence = (count: number, ts?: number): LivePresenceSnapshot => {
    viewerCount = toNonNegInt(count); lastPresenceAtMs = ts ?? now(); emit();
    return { channelId, viewerCount, updatedAtMs: lastPresenceAtMs };
  };

  const removeMsg = (id: string): boolean => {
    const i = messages.findIndex((m) => m.id === id);
    if (i === -1) return false;
    messages.splice(i, 1); return true;
  };

  const receiveFrame = (frame: LiveChatServerFrame | string): void => {
    if (destroyed) return;
    const p = parseLiveChatServerFrame(frame);
    if (!p) return;
    if (p.type === LIVE_CHAT_FRAME_TYPE.CHAT) { pushMsg(p.message); emit(); }
    else if (p.type === LIVE_CHAT_FRAME_TYPE.DELETE) { if (removeMsg(p.messageId)) emit(); }
    else if (p.type === LIVE_CHAT_FRAME_TYPE.TIMEOUT) { purgeUser(p.userId, p.expiresAtMs ?? now() + Math.max(1, p.durationSec) * 1000); emit(); }
    else if (p.type === LIVE_CHAT_FRAME_TYPE.PRESENCE) updatePresence(p.viewerCount, p.updatedAtMs);
  };
  const reject = (reason: NonNullable<LiveChatSendResult['reason']>, retryAfterMs?: number): LiveChatSendResult =>
    ({ accepted: false, reason, ...(retryAfterMs !== undefined ? { retryAfterMs } : {}) });

  const sendMessage = (text: string): LiveChatSendResult => {
    if (destroyed) return reject('destroyed');
    const trimmed = text.trim();
    if (!trimmed) return reject('empty');

    const t = now();
    const exp = activeTimeouts(t)[userId];
    if (exp !== undefined) return reject('timed_out', exp - t);

    const slowMs = slowModeSec * 1000;
    if (role !== 'broadcaster' && role !== 'mod' && slowMs > 0 && t - lastSentAtMs < slowMs) {
      return reject('slow_mode', slowMs - (t - lastSentAtMs));
    }

    seq += 1;
    lastSentAtMs = t;
    const message: LiveChatMessage = { id: `${channelId}-${t}-${seq}`, userId, username, text: trimmed, role, timestampMs: t };

    pushMsg(message);
    session?.send({ type: LIVE_CHAT_FRAME_TYPE.CHAT, channelId, message });
    emit();
    return { accepted: true, message };
  };

  const closeSession = (): void => { session?.close(); session = null; };

  return {
    connect: () => {
      if (destroyed || !options.endpointUrl) return;
      closeSession();
      session = openChatSocketSession({
        url: buildChatSocketUrl(options.endpointUrl, channelId, options.authToken),
        channelId, userId, presenceIntervalMs: presenceMs,
        ...(options.createSocket !== undefined ? { createSocket: options.createSocket } : {}),
        now,
        onOpen: emit, onClose: emit, onMessage: receiveFrame,
      });
    },
    disconnect: () => { if (!session) return; closeSession(); emit(); },
    sendMessage,
    receiveFrame,
    deleteMessage: (id: string) => {
      if (destroyed || !removeMsg(id)) return false;
      session?.send({ type: LIVE_CHAT_FRAME_TYPE.DELETE, channelId, messageId: id });
      emit();
      return true;
    },
    timeoutUser: (uid: string, durationSec: number) => {
      const sec = Math.max(1, Math.floor(durationSec));
      const exp = now() + sec * 1000;
      if (destroyed) return exp;

      purgeUser(uid, exp);
      session?.send({ type: LIVE_CHAT_FRAME_TYPE.TIMEOUT, channelId, userId: uid, durationSec: sec, expiresAtMs: exp });
      emit();
      return exp;
    },
    setSlowMode: (s: number) => { slowModeSec = Math.max(0, s); emit(); },
    updatePresence: (n: number) => updatePresence(n),
    getState,
    subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
    destroy: () => { destroyed = true; closeSession(); listeners.clear(); messages.length = 0; timeouts.clear(); },
  };
};

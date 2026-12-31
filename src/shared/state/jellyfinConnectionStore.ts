import { probeServerHealth } from '@openwebclient/app-kit/servers';

/** Persisted Jellyfin bridge connection metadata and session token stored in browser storage. */
export interface JellyfinConnectionRecord {
  readonly serverUrl: string; readonly serverName: string; readonly userId: string | null;
  readonly username: string | null; readonly accessToken: string | null;
  readonly serverVersion?: string; readonly connectedAt?: number;
}

/** Secret-free connection summary safe for UI status badges, diagnostics, and telemetry. */
export interface RedactedJellyfinSummary {
  readonly connected: boolean; readonly serverUrl: string | null; readonly serverName: string | null;
  readonly userId: string | null; readonly username: string | null;
}

/** Result returned by testing a Jellyfin server's `/System/Info/Public` endpoint. */
export interface JellyfinServerProbeResult {
  readonly ok: boolean; readonly serverUrl: string; readonly serverName?: string; readonly version?: string;
  readonly latencyMs: number;
  readonly errorCode?: 'INVALID_URL' | 'MIXED_CONTENT' | 'CORS_OR_PNA_BLOCKED' | 'TIMEOUT' | 'HTTP_ERROR';
  readonly message: string;
}

/** Reactive store contract persisting Jellyfin bridge URLs, user metadata, and tokens. */
export interface JellyfinConnectionStore {
  getConnection(): JellyfinConnectionRecord | null;
  listSavedServers(): ReadonlyArray<JellyfinConnectionRecord>;
  setConnection(record: JellyfinConnectionRecord): JellyfinConnectionRecord;
  switchServer(serverUrl: string): JellyfinConnectionRecord | null;
  removeServer(serverUrl: string): boolean;
  disconnect(): void;
  getRedactedSummary(): RedactedJellyfinSummary;
  subscribe(listener: () => void): () => void;
}

const OPENCLIENT_JELLYFIN_STORAGE_KEY = 'openclient:jellyfin-connection';

/** Normalizes and validates an HTTP(S) Jellyfin bridge URL, stripping trailing slashes. */
export const normalizeJellyfinServerUrl = (raw: string): string => {
  const u = new URL(raw.trim());
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new TypeError('Use http(s)://');
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
};

/** Redacts tokens, auth headers, and `api_key` query parameters from diagnostic messages. */
export const sanitizeJellyfinDiagnostic = (message: string, token?: string | null): string => {
  const s = token && token.length > 3 ? message.split(token).join('[redacted]') : message;
  return s.replace(/Token="[^"]*"|(?:X-Emby-Token[:=]\s*|Bearer\s+)[^\s,;]+/gi, '[redacted]').replace(/([?&]api_key=)[^&\s]+/gi, '$1[redacted]');
};

const str = (o: object, k: string): string | null => { const v = Reflect.get(o, k); return typeof v === 'string' ? v : null; };

const parseRec = (raw: unknown): JellyfinConnectionRecord | null => {
  if (!raw || typeof raw !== 'object') return null;
  try {
    const g = (k: string) => str(raw, k), serverUrl = normalizeJellyfinServerUrl(g('serverUrl') || ''), ver = g('serverVersion'), ts = Reflect.get(raw, 'connectedAt');
    return { serverUrl, serverName: g('serverName') ?? serverUrl, userId: g('userId'), username: g('username'), accessToken: g('accessToken'), ...(ver ? { serverVersion: ver } : {}), ...(typeof ts === 'number' ? { connectedAt: ts } : {}) };
  } catch { return null; }
};

/** Creates a secret-safe, reactive `localStorage`-backed Jellyfin connection store. */
export const createJellyfinConnectionStore = (options: { readonly storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null; readonly storageKey?: string } = {}): JellyfinConnectionStore => {
  const key = options.storageKey ?? OPENCLIENT_JELLYFIN_STORAGE_KEY, subs = new Set<() => void>();
  let store = options.storage, active: string | null = null, list: JellyfinConnectionRecord[] = [];
  if (store === undefined) try { store = localStorage; } catch { store = null; }

  try {
    const p: unknown = JSON.parse(store?.getItem(key) || 'null');
    if (p && typeof p === 'object') {
      const raw = Reflect.get(p, 'servers'), a = str(p, 'activeServerUrl');
      if (Array.isArray(raw)) list = raw.map(parseRec).filter((x): x is JellyfinConnectionRecord => x !== null);
      if (a && list.some((s) => s.serverUrl === a)) active = a;
    }
  } catch { list = []; }

  const save = (nextA: string | null, nextL = list) => {
    active = nextA; list = nextL;
    try { if (!active && !list.length) store?.removeItem(key); else store?.setItem(key, JSON.stringify({ activeServerUrl: active, servers: list })); } catch { return; }
    subs.forEach((f) => f());
  };
  const get = () => (active ? list.find((s) => s.serverUrl === active) ?? null : null);

  return {
    getConnection: get, listSavedServers: () => list.slice(),
    setConnection(input) { const r = parseRec({ ...input, connectedAt: input.connectedAt ?? Date.now() }); if (!r) throw new TypeError('Invalid'); save(r.serverUrl, [...list.filter((s) => s.serverUrl !== r.serverUrl), r]); return r; },
    switchServer(u) { const t = normalizeJellyfinServerUrl(u), f = list.find((s) => s.serverUrl === t) ?? null; if (f) save(f.serverUrl); return f; },
    removeServer(u) { const t = normalizeJellyfinServerUrl(u), was = active === t; save(was ? null : active, list.filter((s) => s.serverUrl !== t)); return was; },
    disconnect() { save(null); },
    getRedactedSummary() { const a = get(); return { connected: Boolean(a), serverUrl: a?.serverUrl ?? null, serverName: a?.serverName ?? null, userId: a?.userId ?? null, username: a?.username ?? null }; },
    subscribe(f) { subs.add(f); return () => { subs.delete(f); }; },
  };
};

/** Probes `/System/Info/Public` on a Jellyfin bridge URL with Mixed-Content, CORS/PNA, and latency diagnostics. */
export const probeJellyfinServer = async (
  rawUrl: string,
  options: { readonly fetchImpl?: typeof fetch | null; readonly pageProtocol?: string | undefined; readonly timeoutMs?: number } = {},
): Promise<JellyfinServerProbeResult> => {
  const p = options.pageProtocol ?? globalThis.location?.protocol, f = options.fetchImpl;
  if (p === 'https:' && /^http:\/\/(?!(localhost|127\.0\.0\.1|\[::1\])(:|\/|$))/i.test(rawUrl.trim())) {
    return { ok: false, serverUrl: rawUrl.trim(), latencyMs: 0, errorCode: 'MIXED_CONTENT', message: 'Mixed Content: npx @openwebclient/middleware' };
  }

  const r = await probeServerHealth({
    serverUrl: rawUrl,
    ...(p ? { pageOrigin: p } : {}),
    ...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
    ...(f ? { fetchImpl: (u, i) => f(u, i) } : {}),
  });

  if (r.ok) return { ...r, message: `${r.serverName ?? 'Jellyfin'}${r.version ? ` v${r.version}` : ''} (${r.latencyMs}ms)` };
  return r.errorCode === 'CORS_OR_PNA_BLOCKED' ? { ...r, message: `${p === 'https:' ? 'CORS/PNA' : 'Offline'}: ${r.message}` } : r;
};

/** Shared default browser `jellyfinConnectionStore` singleton. */
export const jellyfinConnectionStore: JellyfinConnectionStore = createJellyfinConnectionStore();

/** Closed-world inline and boot error codes surfaced in connection and boot recovery flows. */
export const BOOT_ERROR_CODE = Object.freeze({
  NETWORK: 'ERR-NET-001',
  AUTH: 'ERR-AUTH-001',
} as const);
export type BootErrorCode = (typeof BOOT_ERROR_CODE)[keyof typeof BOOT_ERROR_CODE];
export type JellyfinInlineErrorCode = BootErrorCode;
const BOOT_ERROR_CODE_SET = new Set<string>(Object.values(BOOT_ERROR_CODE));
export const isBootErrorCode = (value: unknown): value is BootErrorCode =>
  typeof value === 'string' && BOOT_ERROR_CODE_SET.has(value);

/** Ordered stepped connection & authentication lifecycle states for `/settings` and `/servers`. */
export const CONNECTION_STEP = Object.freeze({
  DISCONNECTED: 'disconnected',
  PROBING: 'probing',
  CONNECTED: 'connected',
  AUTHENTICATING: 'authenticating',
  SIGNED_IN: 'signed-in',
} as const);
export type JellyfinConnectionStep = (typeof CONNECTION_STEP)[keyof typeof CONNECTION_STEP];
const CONNECTION_STEP_SET = new Set<string>(Object.values(CONNECTION_STEP));
export const isConnectionStep = (value: unknown): value is JellyfinConnectionStep =>
  typeof value === 'string' && CONNECTION_STEP_SET.has(value);

/** Derives the initial stepped connection status from a redacted Jellyfin connection summary. */
export const resolveJellyfinConnectionStep = (summary: RedactedJellyfinSummary): JellyfinConnectionStep =>
  (!summary.connected ? CONNECTION_STEP.DISCONNECTED : summary.userId || summary.username ? CONNECTION_STEP.SIGNED_IN : CONNECTION_STEP.CONNECTED);

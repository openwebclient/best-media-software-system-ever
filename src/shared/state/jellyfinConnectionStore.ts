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

/** Default `localStorage` key storing the active and saved Jellyfin bridge connections. */
export const OPENCLIENT_JELLYFIN_STORAGE_KEY = 'openclient:jellyfin-connection';

/** Normalizes and validates an HTTP(S) Jellyfin bridge URL, stripping trailing slashes. */
export function normalizeJellyfinServerUrl(raw: string): string {
  const u = new URL(raw.trim());
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new TypeError('Use http(s)://');
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
}

/** Redacts tokens, auth headers, and `api_key` query parameters from diagnostic messages. */
export function sanitizeJellyfinDiagnostic(message: string, token?: string | null): string {
  const s = token && token.length > 3 ? message.split(token).join('[redacted]') : message;
  return s.replace(/Token="[^"]*"|(?:X-Emby-Token[:=]\s*|Bearer\s+)[^\s,;]+/gi, '[redacted]').replace(/([?&]api_key=)[^&\s]+/gi, '$1[redacted]');
}

const str = (o: object, k: string): string | null => { const v = Reflect.get(o, k); return typeof v === 'string' ? v : null; };

function parseRec(raw: unknown): JellyfinConnectionRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  try {
    const g = (k: string) => str(raw, k), serverUrl = normalizeJellyfinServerUrl(g('serverUrl') || ''), ver = g('serverVersion'), ts = Reflect.get(raw, 'connectedAt');
    return { serverUrl, serverName: g('serverName') ?? serverUrl, userId: g('userId'), username: g('username'), accessToken: g('accessToken'), ...(ver ? { serverVersion: ver } : {}), ...(typeof ts === 'number' ? { connectedAt: ts } : {}) };
  } catch { return null; }
}

/** Creates a secret-safe, reactive `localStorage`-backed Jellyfin connection store. */
export function createJellyfinConnectionStore(options: { readonly storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null; readonly storageKey?: string } = {}): JellyfinConnectionStore {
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
}

/** Probes `/System/Info/Public` on a Jellyfin bridge URL with Mixed-Content, CORS/PNA, and latency diagnostics. */
export async function probeJellyfinServer(
  rawUrl: string,
  options: { readonly fetchImpl?: typeof fetch | null; readonly pageProtocol?: string; readonly timeoutMs?: number } = {},
): Promise<JellyfinServerProbeResult> {
  const t0 = Date.now(), dt = () => Math.max(1, Date.now() - t0);
  const fail = (errorCode: NonNullable<JellyfinServerProbeResult['errorCode']>, message: string, serverUrl = ''): JellyfinServerProbeResult => ({ ok: false, serverUrl, latencyMs: serverUrl ? dt() : 0, errorCode, message });
  let url = '';
  try { url = normalizeJellyfinServerUrl(rawUrl); } catch (e: unknown) { return fail('INVALID_URL', e instanceof Error ? e.message : 'Bad URL'); }

  const u = new URL(url), proto = options.pageProtocol ?? (typeof window < 'u' ? window.location?.protocol : undefined);
  if (proto === 'https:' && u.protocol === 'http:' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname)) return fail('MIXED_CONTENT', 'Mixed Content: use HTTPS', url);
  const fetchFn = options.fetchImpl ?? (typeof fetch < 'u' ? fetch : null);
  if (!fetchFn) return fail('CORS_OR_PNA_BLOCKED', 'No fetch', url);

  const ms = options.timeoutMs ?? 8000, sig = typeof AbortSignal < 'u' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined;
  try {
    const res = await fetchFn(`${url}/System/Info/Public`, sig ? { signal: sig } : undefined);
    if (!res.ok) return fail('HTTP_ERROR', `HTTP ${res.status}`, url);
    const rec: unknown = await res.json(), obj = rec && typeof rec === 'object' ? rec : {}, serverName = str(obj, 'ServerName') || 'Jellyfin', version = str(obj, 'Version'), latencyMs = dt();
    return { ok: true, serverUrl: url, serverName, latencyMs, ...(version ? { version } : {}), message: `${serverName}${version ? ` v${version}` : ''} (${latencyMs}ms)` };
  } catch (err: unknown) {
    const isE = err instanceof Error;
    if (isE && (err.name === 'AbortError' || err.name === 'TimeoutError')) return fail('TIMEOUT', `Timeout ${ms}ms`, url);
    return fail('CORS_OR_PNA_BLOCKED', `${proto === 'https:' ? 'CORS/PNA' : 'Offline'}: ${sanitizeJellyfinDiagnostic(isE ? err.message : String(err))}`, url);
  }
}

/** Shared default browser `jellyfinConnectionStore` singleton. */
export const jellyfinConnectionStore: JellyfinConnectionStore = createJellyfinConnectionStore();

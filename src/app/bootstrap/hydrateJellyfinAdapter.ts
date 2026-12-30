import { createJellyfinBackendAdapter } from '@openwebclient/backend-jellyfin';
import type { DeviceContext } from '@openwebclient/platform/types';
import type { JellyfinConnectionRecord } from '../../shared/state/index.ts';
import type { ComposedBackendAdapter } from '#types';

/** Options for constructing a session-hydrated Jellyfin backend adapter from stored credentials. */
export interface HydrateJellyfinAdapterOptions {
  readonly connection: Pick<JellyfinConnectionRecord, 'serverUrl'> & Partial<JellyfinConnectionRecord>;
  readonly fetchImpl?: typeof fetch | null;
  readonly deviceContext?: Pick<DeviceContext, 'label' | 'playbackProfile'> | null;
}

/** Creates a `createJellyfinBackendAdapter` pre-hydrated with a persisted `{ userId, accessToken }` session. */
export const createHydratedJellyfinBackend = ({ connection, fetchImpl, deviceContext = null }: HydrateJellyfinAdapterOptions): ComposedBackendAdapter => {
  let tok = connection.accessToken ?? null, uid = connection.userId ?? null;
  const uname = connection.username ?? null, base = fetchImpl ?? (typeof fetch < 'u' ? fetch.bind(globalThis) : null);

  const wrapped: typeof fetch | null = base ? (input, init) => {
    let url = input instanceof Request ? input.url : String(input);
    if (uid) { const enc = encodeURIComponent(uid); url = url.replace('/Users//', `/Users/${enc}/`).replace(/([?&]UserId=)(?=&|$)/, `$1${enc}`); }
    const hdr = init?.headers;
    if (!tok || !hdr || Array.isArray(hdr) || hdr instanceof Headers) return base(url, init);

    const h: Record<string, string> = { ...hdr };
    for (const k in h) if (k.toLowerCase() === 'authorization' && !h[k]?.includes('Token=')) h[k] += `, Token="${tok.replace(/"/g, '')}"`;
    return base(url, { ...init, headers: h });
  } : null;

  const a = createJellyfinBackendAdapter({ serverUrl: connection.serverUrl, fetchImpl: wrapped, deviceContext });
  return {
    ...a, label: connection.serverName || a.label,
    auth: {
      ...a.auth,
      getSession() { const cur = a.auth.getSession(); return cur.authenticated || !tok ? cur : { ...cur, authenticated: true, accessToken: tok, userId: uid, user: uid ? { id: uid, ...(uname ? { name: uname } : {}) } : null }; },
      signOut() { tok = uid = null; return a.auth.signOut(); },
    },
    profiles: { ...a.profiles, async list() { const xs = await a.profiles.list(); return xs.length || !uid ? xs : [{ id: uid, name: uname || 'User', maturity: 'Server Policy' }]; } },
    playback: { ...a.playback, async resolvePlaybackInfo(id, o) { const i = await a.playback.resolvePlaybackInfo(id, o); return !tok || i.streamUrl.includes('api_key=') ? i : { ...i, streamUrl: `${i.streamUrl}${i.streamUrl.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(tok)}` }; } },
    connectSocket(o = {}) { return a.connectSocket(o.accessToken === undefined && tok ? { ...o, accessToken: tok } : o); },
  };
};

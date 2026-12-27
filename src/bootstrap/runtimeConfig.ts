/** Runtime drop-in configuration injected via `window.__OPENCLIENT_CONFIG__` without rebuilding `dist/`. */
export interface OpenClientRuntimeConfig {
  readonly backendMode?: string;
  readonly serverUrl?: string;
  readonly uiMode?: 'web' | 'tv';
  /** Optional toast auto-dismiss timeout in ms; defaults to the shared composer constant. */
  readonly notificationAutoDismissMs?: number;
}

/** Resolved runtime backend mode, UI layout mode (`web` | `tv`), and optional live server URL for browser bootstrap. */
export interface ResolvedRuntimeBootConfig {
  readonly mode: string;
  readonly serverUrl: string | null;
  readonly uiMode: 'web' | 'tv';
}

/** Inputs used to resolve initial backend mode and server URL with deterministic precedence. */
export interface ResolveRuntimeBootConfigInput {
  readonly search?: string;
  readonly origin?: string;
  readonly injectedConfig?: OpenClientRuntimeConfig | null;
  readonly ssrBackendMode?: string | null;
}

function normalizeServerUrl(raw: string | null | undefined, origin: string): string | null {
  const value = String(raw || '').trim();
  if (!value) return null;
  if (value === 'same-origin') return origin || null;
  if (value.startsWith('/') && origin) return `${origin.replace(/\/+$/, '')}${value}`;

  return value;
}

/**
 * Resolves browser backend mode & server URL with strict precedence:
 * URL query (`?backend`/`?server`) > `window.__OPENCLIENT_CONFIG__` > SSR state > `'jellyfin'`.
 */
export function resolveRuntimeBootConfig(
  input: ResolveRuntimeBootConfigInput = {},
): ResolvedRuntimeBootConfig {
  const params = new URLSearchParams(input.search ?? '');
  const origin = input.origin ?? '', injected = input.injectedConfig ?? null;
  const gp = (k: string) => params.get(k)?.trim() || null;

  const queryMode = gp('backend'), queryServer = gp('server');
  const injectedMode = injected?.backendMode?.trim() || null;
  const injectedServer = injected?.serverUrl?.trim() || null;

  const mode = queryMode || (queryServer ? 'jellyfin-live' : null) || injectedMode || (injectedServer ? 'jellyfin-live' : null) || input.ssrBackendMode || 'jellyfin';
  const serverUrl = normalizeServerUrl(queryServer ?? injectedServer, origin);
  const uiMode: 'web' | 'tv' = (params.get('ui') || injected?.uiMode || 'web').trim().toLowerCase() === 'tv' ? 'tv' : 'web';

  return { mode, serverUrl, uiMode };
}

/** Renders a safe `openclient-config.js` payload for Docker runtime env injection or Jellyfin `--webdir` drop-ins. */
export function renderOpenClientConfigScript(config: OpenClientRuntimeConfig = {}): string {
  const payload = JSON.stringify(config)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');

  return `window.__OPENCLIENT_CONFIG__ = Object.assign({}, window.__OPENCLIENT_CONFIG__ || {}, ${payload});\n`;
}

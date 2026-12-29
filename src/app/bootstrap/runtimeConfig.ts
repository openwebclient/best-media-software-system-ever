import {
  renderRuntimeConfigScript as renderEnvConfigScript,
  resolveRuntimeBootConfig as resolveEnvBootConfig,
} from '@openwebclient/client-env-config/boot-config';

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

/**
 * Resolves browser backend mode & server URL with strict precedence:
 * URL query (`?backend`/`?server`) > `window.__OPENCLIENT_CONFIG__` > SSR state > `'jellyfin'`.
 */
export const resolveRuntimeBootConfig = (
  input: ResolveRuntimeBootConfigInput = {},
): ResolvedRuntimeBootConfig => {
  const resolved: unknown = resolveEnvBootConfig(input);
  const rawMode = typeof resolved === 'object' && resolved !== null ? Reflect.get(resolved, 'mode') : undefined;
  const rawServer = typeof resolved === 'object' && resolved !== null ? Reflect.get(resolved, 'serverUrl') : undefined;
  const rawUiMode = typeof resolved === 'object' && resolved !== null ? Reflect.get(resolved, 'uiMode') : undefined;

  return {
    mode: typeof rawMode === 'string' && rawMode ? rawMode : 'jellyfin',
    serverUrl: typeof rawServer === 'string' ? rawServer : null,
    uiMode: rawUiMode === 'tv' ? 'tv' : 'web',
  };
};

/** Renders a safe `openclient-config.js` payload for Docker runtime env injection or Jellyfin `--webdir` drop-ins. */
export const renderOpenClientConfigScript = (config: OpenClientRuntimeConfig = {}): string => {
  return renderEnvConfigScript(config);
};

/** Canonical alias for `renderOpenClientConfigScript` matching `@openwebclient/client-env-config/boot-config`. */
export const renderRuntimeConfigScript = renderOpenClientConfigScript;

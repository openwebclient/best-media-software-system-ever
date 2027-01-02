import {
  renderRuntimeConfigScript as renderEnvConfigScript,
  resolveRuntimeBootConfig as resolveEnvBootConfig,
} from '@openwebclient/client-env-config/boot-config';
import { BACKEND_FLAVOR, isUiMode, UI_MODE, type UiMode } from '#types';

/** Runtime drop-in configuration injected via `window.__OPENCLIENT_CONFIG__` without rebuilding `dist/`. */
export interface OpenClientRuntimeConfig {
  readonly backendMode?: string;
  readonly serverUrl?: string;
  readonly uiMode?: UiMode;
  /** Optional toast auto-dismiss timeout in ms; defaults to the shared composer constant. */
  readonly notificationAutoDismissMs?: number;
}

/** Resolved runtime backend mode, UI layout mode (`web` | `tv`), and optional live server URL for browser bootstrap. */
export interface ResolvedRuntimeBootConfig {
  readonly mode: string;
  readonly serverUrl: string | null;
  readonly uiMode: UiMode;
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
  const r: unknown = resolveEnvBootConfig(input);
  const g = (k: string): unknown => (typeof r === 'object' && r !== null ? Reflect.get(r, k) : undefined);
  const rawMode = g('mode'), rawServer = g('serverUrl'), rawUiMode = g('uiMode');
  return {
    mode: typeof rawMode === 'string' && rawMode ? rawMode : BACKEND_FLAVOR.JELLYFIN,
    serverUrl: typeof rawServer === 'string' ? rawServer : null,
    uiMode: isUiMode(rawUiMode) ? rawUiMode : UI_MODE.WEB,
  };
};

/** Renders a safe `openclient-config.js` payload for Docker runtime env injection or Jellyfin `--webdir` drop-ins. */
export const renderOpenClientConfigScript = (config: OpenClientRuntimeConfig = {}): string => renderEnvConfigScript(config);

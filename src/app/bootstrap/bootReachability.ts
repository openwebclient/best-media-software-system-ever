import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { createStreamingOttBackendAdapter } from '@openwebclient/backend-ott';
import {
  BOOT_ERROR_CATEGORY,
  BOOT_ERROR_CODE,
  BOOT_ERROR_REGISTRY,
  isBootErrorCategory,
  jellyfinConnectionStore,
  probeJellyfinServer,
  type BootErrorCategory,
  type BootErrorCode,
} from '../../shared/state/jellyfinConnectionStore.ts';
import { parseSsrTargetConfig } from '../../shared/state/ssrStateParsers.ts';
import { BACKEND_FLAVOR, type ComposedBackendAdapter, type TargetConfig } from '#types';
import { ensureComposerComponentsForView } from '../lazyComponentGroups.ts';
import { BOOT_AUTH_ERROR_PATTERN } from './bootPatterns.ts';
import { createHydratedJellyfinBackend } from './hydrateJellyfinAdapter.ts';

export const FAST_FAIL_BOOT_TIMEOUT_MS = 1500;
export const FAST_FAIL_MAX_RETRIES = 0;
const TV_TARGETS = new Set(['tizen', 'webos', 'vidaa', 'playstation', 'xbox']);

export { BOOT_ERROR_CATEGORY, isBootErrorCategory, type BootErrorCategory };

/** Closed-world runtime backend modes supported by browser bootstrap. */
export const RUNTIME_MODE = Object.freeze({
  JELLYFIN: 'jellyfin',
  JELLYFIN_LIVE: 'jellyfin-live',
  OTT: 'ott',
  OTT_LIVE: 'ott-live',
} as const);
export type RuntimeMode = (typeof RUNTIME_MODE)[keyof typeof RUNTIME_MODE];
const RUNTIME_MODE_SET = new Set<string>(Object.values(RUNTIME_MODE));
export const isRuntimeMode = (value: unknown): value is RuntimeMode =>
  typeof value === 'string' && RUNTIME_MODE_SET.has(value);

/** Structured fast-fail boot failure preserving the interrupted route (e.g. `/player/:id`). */
export interface BootReachabilityFailure {
  readonly ok: false;
  readonly code: BootErrorCode;
  readonly category: BootErrorCategory;
  readonly message: string;
  readonly retryable: true;
  readonly preservedRoutePath: string;
}

export const parseTargetConfigPayload = (raw: unknown): TargetConfig => {
  const parsed = parseSsrTargetConfig(raw);
  if (!parsed) throw new TypeError('missing targetId');
  return parsed;
};

export const withTarget = (base: TargetConfig, targetId: string): TargetConfig => {
  const tv = TV_TARGETS.has(targetId);
  return { ...base, targetId, deviceOverrides: { ...base.deviceOverrides, safeAreaInsetPx: tv ? 32 : 0 }, featureFlags: { ...base.featureFlags, virtualKeyboard: tv } };
};

export const createSelectedBackend = (mode: RuntimeMode, serverUrl: string | null): ComposedBackendAdapter => {
  if (mode === RUNTIME_MODE.JELLYFIN_LIVE) {
    const saved = jellyfinConnectionStore.getConnection();
    return createHydratedJellyfinBackend({ connection: saved && (!serverUrl || saved.serverUrl === serverUrl) ? saved : { serverUrl: serverUrl || 'http://localhost:8096' } });
  }
  return mode === RUNTIME_MODE.OTT_LIVE
    ? createStreamingOttBackendAdapter({ baseUrl: serverUrl || 'https://api.ott.example.com' })
    : createInMemoryBackendAdapter({ flavor: mode === RUNTIME_MODE.OTT ? BACKEND_FLAVOR.OTT : BACKEND_FLAVOR.JELLYFIN });
};

const bootFail = (isAuthFailure: boolean, message: string, routePath: string): BootReachabilityFailure => {
  const descriptor = BOOT_ERROR_REGISTRY[isAuthFailure ? BOOT_ERROR_CODE.AUTH : BOOT_ERROR_CODE.NETWORK];
  return {
    ok: false,
    code: descriptor.code,
    category: descriptor.category,
    message: message || descriptor.defaultMessage,
    retryable: true,
    preservedRoutePath: routePath || '/',
  };
};

/** Classifies an unexpected live-boot exception into `ERR-AUTH-001` or `ERR-NET-001`. */
export const classifyBootFailure = (error: unknown, routePath: string): BootReachabilityFailure =>
  bootFail(BOOT_AUTH_ERROR_PATTERN.test(String(error)), error instanceof Error ? error.message : String(error), routePath);

/** Probes live server reachability with a 1500ms timeout and `maxRetries: 0` before full boot. */
export const verifyLiveBootReachability = async (options: {
  readonly mode: RuntimeMode; readonly serverUrl: string | null; readonly routePath: string; readonly hasSavedToken: boolean;
  readonly accessToken?: string | null; readonly userId?: string | null;
  readonly fetchImpl?: typeof fetch | null; readonly pageProtocol?: string; readonly timeoutMs?: number;
}): Promise<{ readonly ok: true } | BootReachabilityFailure> => {
  if (options.mode !== RUNTIME_MODE.JELLYFIN_LIVE) return { ok: true };
  const targetUrl = options.serverUrl || jellyfinConnectionStore.getConnection()?.serverUrl || 'http://localhost:8096';
  const timeoutMs = options.timeoutMs ?? FAST_FAIL_BOOT_TIMEOUT_MS;
  const probeResult = await probeJellyfinServer(targetUrl, { timeoutMs, pageProtocol: options.pageProtocol, ...(options.fetchImpl !== undefined ? { fetchImpl: options.fetchImpl } : {}) });

  if (!probeResult.ok) return bootFail(false, probeResult.message || targetUrl, options.routePath);
  if (!options.hasSavedToken) return bootFail(true, `Sign in (${probeResult.serverName ?? targetUrl})`, options.routePath);
  if (!options.accessToken) return { ok: true };

  const f = options.fetchImpl ?? (typeof fetch < 'u' ? fetch.bind(globalThis) : null);
  if (!f) return options.userId ? { ok: true } : bootFail(true, `Sign in (${probeResult.serverName ?? targetUrl})`, options.routePath);

  const auth = `MediaBrowser Client="OpenClient Media", Device="Browser Client", DeviceId="openclient-device-1", Version="0.1.0", Token="${options.accessToken.replace(/"/g, '')}"`;
  const ctrl = typeof AbortController < 'u' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;

  try {
    const res = await f(`${targetUrl.replace(/\/+$/, '')}/Users/Me`, { headers: { Authorization: auth, Accept: 'application/json' }, ...(ctrl ? { signal: ctrl.signal } : {}) });
    if (res.status === 401 || res.status === 403 || !res.ok) return bootFail(true, `Session expired (${probeResult.serverName ?? targetUrl})`, options.routePath);
    if (!options.userId) {
      const me: unknown = await res.json().catch(() => null);
      const meId = me && typeof me === 'object' ? Reflect.get(me, 'Id') : null;
      if (typeof meId !== 'string' || !meId) return bootFail(true, `Sign in (${probeResult.serverName ?? targetUrl})`, options.routePath);
    }
  } catch {
    if (!options.userId) return bootFail(true, `Sign in (${probeResult.serverName ?? targetUrl})`, options.routePath);
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
  return { ok: true };
};

export type RestartWithMode = (mode: RuntimeMode, serverOverride: string | null, announceKind?: 'target' | 'backend' | 'fallback', navigateTo?: string) => Promise<void>;

/** Mounts the fast-fail `<sbc-error-screen>` with retry, reauth, and demo-home recovery actions. */
export const showBootError = (root: HTMLElement | null, failure: BootReachabilityFailure, serverUrl: string | null, restartWithMode: RestartWithMode): void => {
  if (!root) return;
  void ensureComposerComponentsForView('error');
  root.innerHTML = '<sbc-error-screen></sbc-error-screen>';

  const errorScreen = root.firstElementChild;
  if (!errorScreen) return;
  Object.assign(errorScreen, { errorInfo: { code: failure.code, category: failure.category, message: `${failure.message} (${failure.preservedRoutePath})`, retryable: true } });

  errorScreen.addEventListener?.('sbc-error-recovery', (event: Event) => {
    const action = Reflect.get(Reflect.get(event, 'detail') ?? {}, 'action');
    if (action === 'retry') void restartWithMode(RUNTIME_MODE.JELLYFIN_LIVE, serverUrl, undefined, failure.preservedRoutePath);
    else if (action === 'reauth') {
      void restartWithMode(RUNTIME_MODE.JELLYFIN, null, undefined, `/settings?tab=servers&reauth=1&next=${encodeURIComponent(failure.preservedRoutePath)}`);
    } else if (action === 'home') {
      jellyfinConnectionStore.disconnect();
      void restartWithMode(RUNTIME_MODE.JELLYFIN, null, 'fallback', '/');
    }
  });
};

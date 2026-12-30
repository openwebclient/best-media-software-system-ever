import { createSpaBootPipeline } from '@build-once-spa/app-boot';
import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import { createMediaBootPreset } from '@openwebclient/app-kit/app';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { createStreamingOttBackendAdapter } from '@openwebclient/backend-ott';
import { runA11yAudit } from '@openwebclient/core';
import { resolveNotificationAutoDismissMs } from '@openwebclient/ui-chrome/chrome';
import { applyDeviceTargetPresentation, applyTheme, DEFAULT_THEME_ID } from '@openwebclient/ui-tokens/theme';
import { createHydratedJellyfinBackend } from './bootstrap/hydrateJellyfinAdapter.ts';
import { resolveRuntimeBootConfig, type OpenClientRuntimeConfig } from './bootstrap/runtimeConfig.ts';
import { APP_ROUTE_METADATA, composerViewRegistry, loadViewRenderer } from './composerRoutes.ts';
import { createComposerApp } from './createComposerApp.ts';
import { ensureComposerComponentsForView } from './lazyComponentGroups.ts';
import { mountMediaViews } from './shell/mountMediaViews.ts';
import { jellyfinConnectionStore, probeJellyfinServer } from '../shared/state/jellyfinConnectionStore.ts';
import { applySsrInitialState, readSsrInitialState, type SsrInitialStatePayload } from '../shared/state/ssrHydration.ts';
import { parseSsrTargetConfig } from '../shared/state/ssrStateParsers.ts';
import type { ComposedBackendAdapter, ComposerApp, TargetConfig } from '#types';

declare global { interface Window { __OPENCLIENT_CONFIG__?: OpenClientRuntimeConfig; } }

export const FAST_FAIL_BOOT_TIMEOUT_MS = 1500;
export const FAST_FAIL_MAX_RETRIES = 0;

/** Structured fast-fail boot failure preserving the interrupted route (e.g. `/player/:id`). */
export interface BootReachabilityFailure {
  readonly ok: false; readonly code: 'ERR-NET-001' | 'ERR-AUTH-001'; readonly category: 'network' | 'auth';
  readonly message: string; readonly retryable: true; readonly preservedRoutePath: string; readonly serverUrl: string;
}

const TV_TARGETS = new Set(['tizen', 'webos', 'vidaa', 'playstation', 'xbox']);
const byId = (id: string): HTMLElement | null => document.getElementById(id);
const searchParams = (): URLSearchParams => new URLSearchParams(window.location.search);
let disposeBoot: (() => Promise<void>) | null = null;
let cachedTargetConfig: TargetConfig | null = null, pendingSsrState: SsrInitialStatePayload | null = null;
let activeMode = 'jellyfin', activeServerOverride: string | null = null;

const bootFail = (a: boolean, m: string, p: string, u: string): BootReachabilityFailure =>
  ({ ok: false, code: a ? 'ERR-AUTH-001' : 'ERR-NET-001', category: a ? 'auth' : 'network', message: m, retryable: true, preservedRoutePath: p || '/', serverUrl: u });

/** Classifies an unexpected live-boot exception into `ERR-AUTH-001` or `ERR-NET-001`. */
export const classifyBootFailure = (e: unknown, p: string, u: string): BootReachabilityFailure =>
  bootFail(/\b(401|403|unauth|token|auth)\b/i.test(String(e)), e instanceof Error ? e.message : String(e), p, u);

/** Probes live server reachability with a 1500ms timeout and `maxRetries: 0` before full boot. */
export const verifyLiveBootReachability = async (o: {
  readonly mode: string; readonly serverUrl: string | null; readonly routePath: string; readonly hasSavedToken: boolean;
  readonly fetchImpl?: typeof fetch | null; readonly pageProtocol?: string; readonly timeoutMs?: number;
}): Promise<{ readonly ok: true } | BootReachabilityFailure> => {
  if (o.mode !== 'jellyfin-live') return { ok: true };
  const u = o.serverUrl || jellyfinConnectionStore.getConnection()?.serverUrl || 'http://localhost:8096';
  const r = await probeJellyfinServer(u, { timeoutMs: o.timeoutMs ?? 1500, ...(o.fetchImpl !== undefined ? { fetchImpl: o.fetchImpl } : {}), ...(o.pageProtocol !== undefined ? { pageProtocol: o.pageProtocol } : {}) });
  return !r.ok ? bootFail(false, r.message || u, o.routePath, u) : o.hasSavedToken ? { ok: true } : bootFail(true, `Sign in (${r.serverName ?? u})`, o.routePath, u);
};

export const parseTargetConfigPayload = (raw: unknown): TargetConfig => {
  const parsed = parseSsrTargetConfig(raw);
  if (!parsed) throw new TypeError('missing targetId');
  return parsed;
};

export const withTarget = (base: TargetConfig, targetId: string): TargetConfig => {
  const tv = TV_TARGETS.has(targetId);
  return { ...base, targetId, deviceOverrides: { ...base.deviceOverrides, safeAreaInsetPx: tv ? 32 : 0 }, featureFlags: { ...base.featureFlags, virtualKeyboard: tv } };
};

export const createSelectedBackend = (mode: string, serverUrl: string | null): ComposedBackendAdapter => {
  if (mode === 'jellyfin-live') {
    const saved = jellyfinConnectionStore.getConnection();
    return createHydratedJellyfinBackend({ connection: saved && (!serverUrl || saved.serverUrl === serverUrl) ? saved : { serverUrl: serverUrl || 'http://localhost:8096' } });
  }
  return mode === 'ott-live'
    ? createStreamingOttBackendAdapter({ baseUrl: serverUrl || 'https://api.ott.example.com' })
    : createInMemoryBackendAdapter({ flavor: mode === 'ott' ? 'ott' : 'jellyfin' });
};

const showBootError = (root: HTMLElement | null, x: BootReachabilityFailure, srv: string | null): void => {
  if (!root) return;
  void ensureComposerComponentsForView('error');
  root.innerHTML = `<section data-preserved-route="${x.preservedRoutePath}" data-error-code="${x.code}"><sbc-error-screen></sbc-error-screen><button type="button" data-action="reconnect-server">Reconnect Server</button></section>`;

  const w = root.firstElementChild, s = w?.firstElementChild, recon = () => void startWithMode('jellyfin', null, undefined, `/servers?next=${encodeURIComponent(x.preservedRoutePath)}`);
  if (s) {
    Object.assign(s, { errorInfo: { code: x.code, category: x.category, message: `${x.message} (${x.preservedRoutePath})`, retryable: true } });
    s.addEventListener?.('sbc-error-recovery', (ev: Event) => {
      const a = Reflect.get(Reflect.get(ev, 'detail') ?? {}, 'action');
      if (a === 'retry') void startWithMode('jellyfin-live', srv, undefined, x.preservedRoutePath);
      else if (a === 'reauth') recon();
      else if (a === 'home') void startWithMode('jellyfin', null, 'fallback', '/');
    });
  }
  w?.lastElementChild?.addEventListener?.('click', recon);
};

const startWithMode = async (mode: string, serverOverride: string | null = null, announceKind?: 'target' | 'backend' | 'fallback', navigateTo?: string): Promise<void> => {
  await disposeBoot?.(); disposeBoot = null;
  const targetConfig = cachedTargetConfig;
  if (!targetConfig) return;

  activeMode = mode; activeServerOverride = serverOverride;
  let activeApp: ComposerApp | null = null;
  const root = byId('app'), preservedPath = navigateTo || `${window.location.pathname}${window.location.search}${window.location.hash}`;

  if (mode === 'jellyfin-live') {
    const reachability = await verifyLiveBootReachability({ mode, serverUrl: serverOverride, routePath: preservedPath, hasSavedToken: Boolean(jellyfinConnectionStore.getConnection()?.accessToken) });
    if (!reachability.ok) { showBootError(root, reachability, serverOverride); return; }
  }

  const preset = createMediaBootPreset({
    appName: 'bmsse', routes: APP_ROUTE_METADATA, navItems: [],
    viewRegistry: composerViewRegistry, ensureComponentsForView: ensureComposerComponentsForView,
    getShellElements: () => ({ viewHostEl: root }),
  });

  const pipeline = createSpaBootPipeline<{ readonly app: ComposerApp }, void, undefined, void>({
    onPhase: (entry) => { activeApp?.eventBus.emit('app:boot-stage', entry); },
    env: async ({ onDispose }) => {
      const app = createComposerApp({
        targetConfig, routes: APP_ROUTE_METADATA, backend: createSelectedBackend(mode, serverOverride),
        notificationAutoDismissMs: resolveNotificationAutoDismissMs(window.__OPENCLIENT_CONFIG__?.notificationAutoDismissMs),
      });
      activeApp = app;

      try { onDispose((await app.boot()).stop); } catch (err: unknown) {
        if (mode === 'jellyfin-live') showBootError(root, classifyBootFailure(err, preservedPath, serverOverride || 'http://localhost:8096'), serverOverride);
        throw err;
      }

      if (navigateTo) app.router.navigate(navigateTo);
      return { app };
    },
    prepare: ({ onDispose }) => preset.prepare?.({ env: undefined, onDispose }),
    preloadRoute: async ({ env }) => {
      const v = env?.app.router.getCurrent().matched?.view || 'home';
      await Promise.all([loadViewRenderer(v), ensureComposerComponentsForView(v)]);
    },
    mount: ({ env, onDispose }) => {
      const switchBackend = (m: string) => { void startWithMode(m, null, 'backend'); };
      if (env && root) {
        onDispose(mountMediaViews(env.app, root, {
          onSwitchBackend: switchBackend,
          onSwitchTarget: (t) => { if (cachedTargetConfig) { cachedTargetConfig = withTarget(cachedTargetConfig, t); void startWithMode(activeMode, activeServerOverride, 'target'); } },
          onConnectJellyfin: () => { const c = jellyfinConnectionStore.getConnection(); if (c) void startWithMode('jellyfin-live', c.serverUrl, 'backend', env.app.router.getCurrent().path !== '/' ? '/' : undefined); },
          onDisconnectJellyfin: () => switchBackend('jellyfin'),
        }));
      }
    },
    start: ({ env }) => {
      const app = env?.app;
      if (!app) return;

      if (pendingSsrState?.backendMode === activeMode) {
        applySsrInitialState(app.store, pendingSsrState);
        if (document.documentElement) document.documentElement.dataset['ssrHydrated'] = '1';
        pendingSsrState = null;
      }

      const pres = applyDeviceTargetPresentation(app.deviceContext);
      if (announceKind) {
        const msg = announceKind === 'fallback' ? 'Jellyfin offline; demo mode.' : announceKind === 'target' ? `Device target: ${pres.summary}` : `Switched source: ${activeMode === 'ott' ? 'Streaming OTT' : 'Jellyfin Server'}`;
        app.store.dispatch('NOTIFICATION/PUSH', { message: msg });
      }

      if (searchParams().get('a11y') === '1') {
        const el = byId('openclient-a11y-report') ?? Object.assign(document.createElement('pre'), { id: 'openclient-a11y-report', hidden: true });
        if (!el.parentNode) document.body.appendChild(el);
        el.textContent = JSON.stringify(runA11yAudit(document, { requireMainLandmark: true, includeShadowDom: true }));
      }
    },
  });

  try { disposeBoot = (await pipeline.boot()).dispose; } catch (err: unknown) { if (mode !== 'jellyfin-live') throw err; }
};

const bootstrapBrowserApp = async (): Promise<void> => {
  pendingSsrState = readSsrInitialState();
  if (!pendingSsrState?.targetConfig) {
    const res = await fetch(resolveStaticAssetUrl('/release-target.json'));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    cachedTargetConfig = parseTargetConfigPayload(await res.json());
  } else cachedTargetConfig = pendingSsrState.targetConfig;

  const sp = searchParams(), { location } = window;
  const boot = resolveRuntimeBootConfig({ search: location.search, origin: location.origin, injectedConfig: window.__OPENCLIENT_CONFIG__ ?? null, ssrBackendMode: pendingSsrState?.backendMode ?? null });
  applyTheme(sp.get('theme') || DEFAULT_THEME_ID);

  const nextTarget = sp.get('target') || (boot.uiMode === 'tv' && cachedTargetConfig?.targetId === 'desktop-web' ? 'tizen' : '');
  if (nextTarget && cachedTargetConfig) cachedTargetConfig = withTarget(cachedTargetConfig, nextTarget);

  const saved = !sp.get('backend') && !boot.serverUrl ? jellyfinConnectionStore.getConnection() : null;
  await startWithMode(saved ? 'jellyfin-live' : boot.mode, saved?.serverUrl ?? boot.serverUrl);
};

/** Runs browser bootstrap when the DOM is available, surfacing failures in the root mount. */
export const runBrowserEntry = (): void => {
  if (typeof window < 'u' && typeof document < 'u') {
    bootstrapBrowserApp().catch((err: unknown) => {
      const root = byId('app');
      if (root) root.textContent = `Boot error: ${err instanceof Error ? err.message : String(err)}`;
    });
  }
};

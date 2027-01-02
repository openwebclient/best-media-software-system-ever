import { createSpaBootPipeline, preloadInitialRoute, resolveTargetDocument } from '@build-once-spa/app-boot';
import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import { runA11yAudit } from '@openwebclient/core';
import { resolveNotificationAutoDismissMs } from '@openwebclient/ui-chrome/chrome';
import { applyDeviceTargetPresentation, applyTheme, DEFAULT_THEME_ID } from '@openwebclient/ui-tokens/theme';
import {
  RUNTIME_MODE, classifyBootFailure, createSelectedBackend, isRuntimeMode, parseTargetConfigPayload,
  showBootError, verifyLiveBootReachability, withTarget, type RuntimeMode,
} from './bootstrap/bootReachability.ts';
import { resolveRuntimeBootConfig, type OpenClientRuntimeConfig } from './bootstrap/runtimeConfig.ts';
import { APP_ROUTE_METADATA, COMPOSER_ROUTES } from './composerRoutes.ts';
import { createComposerApp } from './createComposerApp.ts';
import { mountMediaViews } from './shell/mountMediaViews.ts';
import { jellyfinConnectionStore, BOOT_ERROR_CODE } from '../shared/state/jellyfinConnectionStore.ts';
import { APP_EVENTS, STORE_ACTIONS, UI_MODE } from '#types';
import { applySsrInitialState, readSsrInitialState, type SsrInitialStatePayload } from '../shared/state/ssrHydration.ts';
import type { ComposerApp, TargetConfig } from '#types';

export {
  BOOT_ERROR_CATEGORY, FAST_FAIL_BOOT_TIMEOUT_MS, FAST_FAIL_MAX_RETRIES, isBootErrorCategory,
  type BootErrorCategory, type BootReachabilityFailure, type RuntimeMode,
} from './bootstrap/bootReachability.ts';
export { RUNTIME_MODE, classifyBootFailure, createSelectedBackend, isRuntimeMode, parseTargetConfigPayload, verifyLiveBootReachability, withTarget };
export {
  BOOT_ERROR_CODE, BOOT_ERROR_REGISTRY, isBootErrorCode,
  type BootErrorCode, type BootErrorDescriptor,
} from '../shared/state/jellyfinConnectionStore.ts';

declare global { interface Window { __OPENCLIENT_CONFIG__?: OpenClientRuntimeConfig; } }

const getDoc = (): Document | null => resolveTargetDocument(undefined, undefined);
const byId = (id: string): HTMLElement | null => getDoc()?.getElementById(id) ?? null;
const searchParams = (): URLSearchParams => new URLSearchParams(window.location.search);
const clearStaleToken = (): void => { const c = jellyfinConnectionStore.getConnection(); if (c?.accessToken) jellyfinConnectionStore.setConnection({ ...c, accessToken: null }); };
const postLoginPath = (fallback: string | undefined): string | undefined => { const n = searchParams().get('next'); return n && n.startsWith('/') && !n.startsWith('//') ? n : fallback; };
let disposeBoot: (() => Promise<void>) | null = null;
let cachedTargetConfig: TargetConfig | null = null, pendingSsrState: SsrInitialStatePayload | null = null;
let activeMode: RuntimeMode = RUNTIME_MODE.JELLYFIN, activeServerOverride: string | null = null;

const startWithMode = async (mode: RuntimeMode, serverOverride: string | null = null, announceKind?: 'target' | 'backend' | 'fallback', navigateTo?: string): Promise<void> => {
  await disposeBoot?.(); disposeBoot = null;
  const targetConfig = cachedTargetConfig;
  if (!targetConfig) return;

  activeMode = mode; activeServerOverride = serverOverride;
  let activeApp: ComposerApp | null = null;
  const root = byId('app'), preservedPath = navigateTo || `${window.location.pathname}${window.location.search}${window.location.hash}`;

  if (mode === RUNTIME_MODE.JELLYFIN_LIVE) {
    const conn = jellyfinConnectionStore.getConnection();
    const reachability = await verifyLiveBootReachability({ mode, serverUrl: serverOverride, routePath: preservedPath, hasSavedToken: Boolean(conn?.accessToken), accessToken: conn?.accessToken ?? null, userId: conn?.userId ?? null });
    if (!reachability.ok) { if (reachability.code === BOOT_ERROR_CODE.AUTH) clearStaleToken(); showBootError(root, reachability, serverOverride, startWithMode); return; }
  }

  const pipeline = createSpaBootPipeline({
    onPhase: (entry) => { activeApp?.eventBus.emit(APP_EVENTS.APP_BOOT_STAGE, entry); },
    env: async ({ track }) => {
      const app = createComposerApp({ targetConfig, routes: APP_ROUTE_METADATA, backend: createSelectedBackend(mode, serverOverride), notificationAutoDismissMs: resolveNotificationAutoDismissMs(window.__OPENCLIENT_CONFIG__?.notificationAutoDismissMs) });
      activeApp = app;

      try { track(await app.boot()); } catch (err: unknown) {
        if (mode === RUNTIME_MODE.JELLYFIN_LIVE) { const f = classifyBootFailure(err, preservedPath); if (f.code === BOOT_ERROR_CODE.AUTH) clearStaleToken(); showBootError(root, f, serverOverride, startWithMode); }
        throw err;
      }
      if (navigateTo) app.router.navigate(navigateTo);
      return { app };
    },
    mount: ({ env, onDispose }) => {
      const switchBackend = (nextMode: string) => { void startWithMode(isRuntimeMode(nextMode) ? nextMode : RUNTIME_MODE.JELLYFIN, null, 'backend'); };
      if (!root) return;
      onDispose(mountMediaViews(env.app, root, {
        onSwitchBackend: switchBackend,
        onSwitchTarget: (t) => { if (cachedTargetConfig) { cachedTargetConfig = withTarget(cachedTargetConfig, t); void startWithMode(activeMode, activeServerOverride, 'target'); } },
        onConnectJellyfin: () => {
          const c = jellyfinConnectionStore.getConnection();
          if (c) void startWithMode(RUNTIME_MODE.JELLYFIN_LIVE, c.serverUrl, 'backend', postLoginPath(env.app.router.getCurrent().path !== '/' ? '/' : undefined));
        },
        onDisconnectJellyfin: () => switchBackend(RUNTIME_MODE.JELLYFIN),
      }));
    },
    preloadRoute: async ({ env }) => {
      await preloadInitialRoute({
        routes: COMPOSER_ROUTES,
        router: { resolveCurrent: () => { const { path, matched } = env.app.router.getCurrent(); return { path, matched: matched?.view ? { view: matched.view } : null }; } },
        resolveFallback: () => COMPOSER_ROUTES[0],
        preload: async (r) => { await r.loadView(); }, onPreload: async (r) => { await r.ensureComponents?.(); },
      });
    },
    start: ({ env }) => {
      const { app } = env, doc = getDoc();

      if (pendingSsrState?.backendMode === activeMode) {
        applySsrInitialState(app.store, pendingSsrState);
        if (doc?.documentElement) doc.documentElement.dataset['ssrHydrated'] = '1';
        pendingSsrState = null;
      }

      const pres = applyDeviceTargetPresentation(app.deviceContext);
      if (announceKind) {
        const msg = announceKind === 'fallback' ? 'Jellyfin offline; demo mode.' : announceKind === 'target' ? `Device target: ${pres.summary}` : `Switched source: ${activeMode === RUNTIME_MODE.OTT ? 'Streaming OTT' : 'Jellyfin Server'}`;
        app.store.dispatch(STORE_ACTIONS.NOTIFICATION_PUSH, { message: msg });
      }

      if (doc && searchParams().get('a11y') === '1') {
        const el = byId('openclient-a11y-report') ?? Object.assign(doc.createElement('pre'), { id: 'openclient-a11y-report', hidden: true });
        if (!el.parentNode) doc.body.appendChild(el);
        el.textContent = JSON.stringify(runA11yAudit(doc, { requireMainLandmark: true, includeShadowDom: true }));
      }
    },
  });

  try { disposeBoot = (await pipeline.boot()).dispose; } catch (err: unknown) { if (mode !== RUNTIME_MODE.JELLYFIN_LIVE) throw err; }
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

  const nextTarget = sp.get('target') || (boot.uiMode === UI_MODE.TV && cachedTargetConfig?.targetId === 'desktop-web' ? 'tizen' : '');
  if (nextTarget && cachedTargetConfig) cachedTargetConfig = withTarget(cachedTargetConfig, nextTarget);

  const saved = !sp.get('backend') && !boot.serverUrl ? jellyfinConnectionStore.getConnection() : null;
  await startWithMode(saved ? RUNTIME_MODE.JELLYFIN_LIVE : isRuntimeMode(boot.mode) ? boot.mode : RUNTIME_MODE.JELLYFIN, saved?.serverUrl ?? boot.serverUrl);
};

/** Runs browser bootstrap when the DOM is available, surfacing failures in the root mount. */
export const runBrowserEntry = (): void => {
  if (typeof window < 'u' && getDoc()) {
    bootstrapBrowserApp().catch((err: unknown) => {
      const root = byId('app'); if (root) root.textContent = `Boot error: ${err instanceof Error ? err.message : String(err)}`;
    });
  }
};

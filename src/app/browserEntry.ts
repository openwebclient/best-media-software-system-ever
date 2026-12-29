import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-contract';
import { createStreamingOttBackendAdapter } from '@openwebclient/backend-ott';
import { runA11yAudit } from '@openwebclient/core';
import { applyDeviceTargetPresentation, applyTheme, DEFAULT_THEME_ID } from '@openwebclient/ui-tokens';
import { createHydratedJellyfinBackend } from './bootstrap/hydrateJellyfinAdapter.ts';
import { resolveRuntimeBootConfig, type OpenClientRuntimeConfig } from './bootstrap/runtimeConfig.ts';
import { createComposerApp } from './createComposerApp.ts';
import { ensureComposerComponentsForView } from './lazyComponentGroups.ts';
import { loadViewRenderer } from './lazyRouteLoaders.ts';
import { APP_ROUTE_METADATA } from './routeTable.ts';
import { jellyfinConnectionStore } from '../shared/state/jellyfinConnectionStore.ts';
import { applySsrInitialState, readSsrInitialState, type SsrInitialStatePayload } from '../shared/state/ssrHydration.ts';
import type { ComposedBackendAdapter, TargetConfig } from '#types';
import { isRecord, pickStrings, readOptString } from '#utils';
import { mountMediaViews } from './shell/index.ts';
import { resolveNotificationAutoDismissMs } from './shell/notificationAutoDismiss.ts';

declare global {
  interface Window { __OPENCLIENT_CONFIG__?: OpenClientRuntimeConfig; }
}

const TV_TARGETS = new Set(['tizen', 'webos', 'vidaa', 'playstation', 'xbox']);
let unmountViews: (() => void) | null = null, stopApp: (() => void) | null = null;
let cachedTargetConfig: TargetConfig | null = null, pendingSsrState: SsrInitialStatePayload | null = null;
let activeMode = 'jellyfin', activeServerOverride: string | null = null;

export const parseTargetConfigPayload = (raw: unknown): TargetConfig => {
  const targetId = readOptString(raw, 'targetId');
  if (!isRecord(raw) || !targetId) throw new TypeError('missing targetId');
  const featureFlags = isRecord(raw['featureFlags']) ? raw['featureFlags'] : undefined;
  return {
    targetId,
    displayName: readOptString(raw, 'displayName') ?? targetId,
    ...pickStrings(raw, ['authMode']),
    ...(featureFlags !== undefined ? { featureFlags } : {}),
  };
};

export const withTarget = (base: TargetConfig, targetId: string): TargetConfig => {
  const isTv = TV_TARGETS.has(targetId);
  return { ...base, targetId, deviceOverrides: { ...(base.deviceOverrides ?? {}), safeAreaInsetPx: isTv ? 32 : 0 }, featureFlags: { ...(base.featureFlags ?? {}), virtualKeyboard: isTv } };
};

export const createSelectedBackend = (mode: string, serverUrl: string | null): ComposedBackendAdapter => {
  if (mode === 'jellyfin-live') {
    const saved = jellyfinConnectionStore.getConnection();
    return createHydratedJellyfinBackend({
      connection: saved && (!serverUrl || saved.serverUrl === serverUrl) ? saved : { serverUrl: serverUrl || 'http://localhost:8096' },
    });
  }
  if (mode === 'ott-live') return createStreamingOttBackendAdapter({ baseUrl: serverUrl || 'https://api.ott.example.com' });
  return createInMemoryBackendAdapter({ flavor: mode === 'ott' ? 'ott' : 'jellyfin' });
};

const startWithMode = async (mode: string, serverOverride: string | null = null, announceKind?: 'target' | 'backend' | 'fallback', navigateTo?: string): Promise<void> => {
  unmountViews?.(); stopApp?.();
  const targetConfig = cachedTargetConfig;
  if (!targetConfig) return;

  activeMode = mode; activeServerOverride = serverOverride;
  const app = createComposerApp({
    targetConfig, routes: APP_ROUTE_METADATA, backend: createSelectedBackend(mode, serverOverride),
    notificationAutoDismissMs: resolveNotificationAutoDismissMs(window.__OPENCLIENT_CONFIG__?.notificationAutoDismissMs),
  });

  try {
    stopApp = (await app.boot()).stop;
  } catch (err: unknown) {
    if (mode === 'jellyfin-live') return startWithMode('jellyfin', null, 'fallback', navigateTo);
    throw err;
  }

  if (navigateTo) app.router.navigate(navigateTo);
  const initialView = app.router.getCurrent().matched?.view || 'home';
  await Promise.all([loadViewRenderer(initialView), ensureComposerComponentsForView(initialView)]);

  if (pendingSsrState?.backendMode === activeMode) {
    applySsrInitialState(app.store, pendingSsrState);
    if (document.documentElement) document.documentElement.dataset['ssrHydrated'] = '1';
    pendingSsrState = null;
  }

  const pres = applyDeviceTargetPresentation(app.deviceContext);
  if (announceKind) {
    app.store.dispatch('NOTIFICATION/PUSH', {
      message: announceKind === 'fallback' ? 'Jellyfin offline; demo mode.'
        : announceKind === 'target' ? `Device target: ${pres.summary}`
          : `Switched source: ${activeMode === 'ott' ? 'Streaming OTT' : 'Jellyfin Server'}`,
    });
  }

  const root = document.getElementById('app');
  if (root) {
    unmountViews = mountMediaViews(app, root, {
      onSwitchBackend: (m) => { void startWithMode(m, null, 'backend'); },
      onSwitchTarget: (t) => { if (!cachedTargetConfig) return; cachedTargetConfig = withTarget(cachedTargetConfig, t); void startWithMode(activeMode, activeServerOverride, 'target'); },
      onConnectJellyfin: () => {
        const c = jellyfinConnectionStore.getConnection();
        if (c) void startWithMode('jellyfin-live', c.serverUrl, 'backend', app.router.getCurrent().path !== '/' ? '/' : undefined);
      },
      onDisconnectJellyfin: () => { void startWithMode('jellyfin', null, 'backend'); },
    });
  }

  if (new URLSearchParams(window.location.search).get('a11y') === '1') {
    const el = document.getElementById('openclient-a11y-report') ?? Object.assign(document.createElement('pre'), { id: 'openclient-a11y-report', hidden: true });
    if (!el.parentNode) document.body.appendChild(el);
    el.textContent = JSON.stringify(runA11yAudit(document, { requireMainLandmark: true, includeShadowDom: true }));
  }
};

const bootstrapBrowserApp = async (): Promise<void> => {
  pendingSsrState = readSsrInitialState();
  if (pendingSsrState?.targetConfig) cachedTargetConfig = pendingSsrState.targetConfig;
  else {
    const res = await fetch(resolveStaticAssetUrl('/release-target.json'));
    if (!res.ok) throw new Error(`Target manifest HTTP ${res.status}`);
    cachedTargetConfig = parseTargetConfigPayload(await res.json());
  }

  const sp = new URLSearchParams(window.location.search);
  const boot = resolveRuntimeBootConfig({
    search: window.location.search, origin: window.location.origin,
    injectedConfig: window.__OPENCLIENT_CONFIG__ ?? null, ssrBackendMode: pendingSsrState?.backendMode ?? null,
  });

  applyTheme(sp.get('theme') || DEFAULT_THEME_ID);
  const reqTarget = sp.get('target');
  if (reqTarget && cachedTargetConfig) cachedTargetConfig = withTarget(cachedTargetConfig, reqTarget);
  else if (boot.uiMode === 'tv' && cachedTargetConfig?.targetId === 'desktop-web') cachedTargetConfig = withTarget(cachedTargetConfig, 'tizen');

  const saved = !sp.get('backend') && !boot.serverUrl ? jellyfinConnectionStore.getConnection() : null;
  await startWithMode(saved ? 'jellyfin-live' : boot.mode, saved?.serverUrl ?? boot.serverUrl);
};

/** Runs browser bootstrap when the DOM is available, surfacing failures in the root mount. */
export const runBrowserEntry = (): void => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  bootstrapBrowserApp().catch((err: unknown) => {
    const root = document.getElementById('app');
    if (root) root.textContent = `Bootstrap error: ${err instanceof Error ? err.message : String(err)}`;
    console.error(err);
  });
};

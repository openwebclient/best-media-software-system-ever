import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import * as sbc from 'shared-browser-client-components';
import { resolveRuntimeBootConfig, type OpenClientRuntimeConfig } from './bootstrap/runtimeConfig.ts';
import { createComposerApp } from './createComposerApp.ts';
import { ensureComposerComponentsForView } from './lazyComponentGroups.ts';
import { loadViewRenderer } from './lazyRouteLoaders.ts';
import { APP_ROUTE_METADATA } from './routeTable.ts';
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

export function parseTargetConfigPayload(raw: unknown): TargetConfig {
  const targetId = readOptString(raw, 'targetId');
  if (!isRecord(raw) || !targetId) throw new TypeError('Invalid target manifest JSON: missing targetId.');
  const featureFlags = isRecord(raw['featureFlags']) ? raw['featureFlags'] : undefined;
  return {
    targetId,
    displayName: readOptString(raw, 'displayName') ?? targetId,
    ...pickStrings(raw, ['authMode']),
    ...(featureFlags !== undefined ? { featureFlags } : {}),
  };
}

export function withTarget(base: TargetConfig, targetId: string): TargetConfig {
  const isTv = TV_TARGETS.has(targetId);
  return { ...base, targetId, deviceOverrides: { ...(base.deviceOverrides ?? {}), safeAreaInsetPx: isTv ? 32 : 0 }, featureFlags: { ...(base.featureFlags ?? {}), virtualKeyboard: isTv } };
}

export function createSelectedBackend(mode: string, serverUrl: string | null): ComposedBackendAdapter {
  if (mode === 'jellyfin-live') return sbc.createJellyfinBackendAdapter({ serverUrl: serverUrl || 'http://localhost:8096' });
  if (mode === 'ott-live') return sbc.createStreamingOttBackendAdapter({ baseUrl: serverUrl || 'https://api.ott.example.com' });
  return sbc.createInMemoryBackendAdapter({ flavor: mode === 'ott' ? 'ott' : 'jellyfin' });
}

async function startWithMode(mode: string, serverOverride: string | null = null, announceKind?: 'target' | 'backend'): Promise<void> {
  unmountViews?.(); stopApp?.();
  if (!cachedTargetConfig) return;

  activeMode = mode; activeServerOverride = serverOverride;
  const app = createComposerApp({
    targetConfig: cachedTargetConfig,
    routes: APP_ROUTE_METADATA,
    backend: createSelectedBackend(mode, serverOverride),
    notificationAutoDismissMs: resolveNotificationAutoDismissMs(window.__OPENCLIENT_CONFIG__?.notificationAutoDismissMs),
  });
  stopApp = (await app.boot()).stop;

  const initialView = app.router.getCurrent().matched?.view || 'home';
  await Promise.all([
    loadViewRenderer(initialView),
    ensureComposerComponentsForView(initialView),
  ]);

  if (pendingSsrState?.backendMode === mode) {
    applySsrInitialState(app.store, pendingSsrState);
    if (document.documentElement) document.documentElement.dataset['ssrHydrated'] = '1';
    pendingSsrState = null;
  }

  const pres = sbc.applyDeviceTargetPresentation(app.deviceContext);
  if (announceKind) {
    app.store.dispatch('NOTIFICATION/PUSH', {
      message: announceKind === 'target' ? `Device target: ${pres.summary}` : `Switched source: ${mode === 'ott' ? 'Streaming OTT' : 'Jellyfin Server'}`,
    });
  }

  const root = document.getElementById('app');
  if (root) {
    unmountViews = mountMediaViews(app, root, {
      onSwitchBackend: (m) => { void startWithMode(m, null, 'backend'); },
      onSwitchTarget: (t) => { if (!cachedTargetConfig) return; cachedTargetConfig = withTarget(cachedTargetConfig, t); void startWithMode(activeMode, activeServerOverride, 'target'); },
    });
  }

  if (new URLSearchParams(window.location.search).get('a11y') === '1') {
    const el = document.getElementById('openclient-a11y-report') ?? Object.assign(document.createElement('pre'), { id: 'openclient-a11y-report', hidden: true });
    if (!el.parentNode) document.body.appendChild(el);
    el.textContent = JSON.stringify(sbc.runA11yAudit(document, { requireMainLandmark: true, includeShadowDom: true }));
  }
}

async function bootstrapBrowserApp(): Promise<void> {
  pendingSsrState = readSsrInitialState();
  if (pendingSsrState?.targetConfig) cachedTargetConfig = pendingSsrState.targetConfig;
  else {
    const targetUrl = resolveStaticAssetUrl('/release-target.json');
    const res = await fetch(targetUrl);
    if (!res.ok) throw new Error(`Failed to load target manifest from ${targetUrl} (${res.status})`);
    cachedTargetConfig = parseTargetConfigPayload(await res.json());
  }

  const urlParams = new URLSearchParams(window.location.search);
  const bootConfig = resolveRuntimeBootConfig({
    search: window.location.search, origin: window.location.origin,
    injectedConfig: window.__OPENCLIENT_CONFIG__ ?? null, ssrBackendMode: pendingSsrState?.backendMode ?? null,
  });

  sbc.applyTheme(urlParams.get('theme') || sbc.DEFAULT_THEME_ID);
  const requestedTarget = urlParams.get('target');
  if (requestedTarget && cachedTargetConfig) cachedTargetConfig = withTarget(cachedTargetConfig, requestedTarget);
  else if (bootConfig.uiMode === 'tv' && cachedTargetConfig?.targetId === 'desktop-web') cachedTargetConfig = withTarget(cachedTargetConfig, 'tizen');

  await startWithMode(bootConfig.mode, bootConfig.serverUrl);
}

/** Runs browser bootstrap when the DOM is available, surfacing failures in the root mount. */
export function runBrowserEntry(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  bootstrapBrowserApp().catch((err: unknown) => {
    const root = document.getElementById('app');
    if (root) root.textContent = `Bootstrap error: ${err instanceof Error ? err.message : String(err)}`;
    console.error(err);
  });
}

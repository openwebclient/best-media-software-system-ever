import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import {
  applyDeviceTargetPresentation,
  applyTheme,
  createInMemoryBackendAdapter,
  createJellyfinBackendAdapter,
  createStreamingOttBackendAdapter,
  DEFAULT_THEME_ID,
  runA11yAudit,
} from 'shared-browser-client-components';
import { resolveRuntimeBootConfig, type OpenClientRuntimeConfig } from './bootstrap/runtimeConfig.ts';
import { createMediaApp } from './createMediaApp.ts';
import { applySsrInitialState, readSsrInitialState, type SsrInitialStatePayload } from './ssr/hydrateInitialState.ts';
import type { ComposedBackendAdapter, TargetConfig } from './types.ts';
import { mountMediaViews } from './views/index.ts';

declare global {
  interface Window {
    __OPENCLIENT_CONFIG__?: OpenClientRuntimeConfig;
  }
}

const TV_TARGETS = new Set(['tizen', 'webos', 'vidaa', 'playstation', 'xbox']);
let unmountViews: (() => void) | null = null;
let stopApp: (() => void) | null = null;
let cachedTargetConfig: TargetConfig | null = null;
let pendingSsrState: SsrInitialStatePayload | null = null;
let activeMode = 'jellyfin';
let activeServerOverride: string | null = null;

function withTarget(base: TargetConfig, targetId: string): TargetConfig {
  const isTv = TV_TARGETS.has(targetId);
  return {
    ...base,
    targetId,
    deviceOverrides: { ...(base.deviceOverrides ?? {}), safeAreaInsetPx: isTv ? 32 : 0 },
    featureFlags: { ...(base.featureFlags ?? {}), virtualKeyboard: isTv },
  };
}

function createSelectedBackend(mode: string, serverUrl: string | null): ComposedBackendAdapter {
  if (mode === 'jellyfin-live') return createJellyfinBackendAdapter({ serverUrl: serverUrl || 'http://localhost:8096' });
  if (mode === 'ott-live') return createStreamingOttBackendAdapter({ baseUrl: serverUrl || 'https://api.ott.example.com' });
  return createInMemoryBackendAdapter({ flavor: mode === 'ott' ? 'ott' : 'jellyfin' });
}

async function startWithMode(
  mode: string,
  serverOverride: string | null = null,
  announceKind?: 'target' | 'backend',
): Promise<void> {
  unmountViews?.();
  stopApp?.();
  if (!cachedTargetConfig) return;

  activeMode = mode;
  activeServerOverride = serverOverride;
  const app = createMediaApp({ targetConfig: cachedTargetConfig, backend: createSelectedBackend(mode, serverOverride) });
  stopApp = (await app.boot()).stop;

  if (pendingSsrState?.backendMode === mode) {
    applySsrInitialState(app.store, pendingSsrState);
    if (document.documentElement) document.documentElement.dataset['ssrHydrated'] = '1';
    pendingSsrState = null;
  }

  const pres = applyDeviceTargetPresentation(app.deviceContext);
  if (announceKind) {
    app.store.dispatch('NOTIFICATION/PUSH', {
      message: announceKind === 'target'
        ? `Device target: ${pres.summary}`
        : `Switched source: ${mode === 'ott' ? 'Streaming OTT' : 'Jellyfin Server'}`,
    });
  }

  const root = document.getElementById('app');
  if (root) {
    unmountViews = mountMediaViews(app, root, {
      onSwitchBackend: (nextMode) => { void startWithMode(nextMode, null, 'backend'); },
      onSwitchTarget: (nextTargetId) => {
        if (!cachedTargetConfig) return;
        cachedTargetConfig = withTarget(cachedTargetConfig, nextTargetId);
        void startWithMode(activeMode, activeServerOverride, 'target');
      },
    });
  }

  if (new URLSearchParams(window.location.search).get('a11y') === '1') {
    const el = document.getElementById('openclient-a11y-report') ?? Object.assign(document.createElement('pre'), { id: 'openclient-a11y-report', hidden: true });
    if (!el.parentNode) document.body.appendChild(el);
    el.textContent = JSON.stringify(runA11yAudit(document, { requireMainLandmark: true, includeShadowDom: true }));
  }
}

async function bootstrapBrowserApp(): Promise<void> {
  pendingSsrState = readSsrInitialState();
  if (pendingSsrState?.targetConfig) {
    cachedTargetConfig = pendingSsrState.targetConfig;
  } else {
    const targetUrl = resolveStaticAssetUrl('/release-target.json');
    const res = await fetch(targetUrl);
    if (!res.ok) throw new Error(`Failed to load target manifest from ${targetUrl} (${res.status})`);
    cachedTargetConfig = (await res.json()) as TargetConfig;
  }

  const urlParams = new URLSearchParams(window.location.search);
  const bootConfig = resolveRuntimeBootConfig({
    search: window.location.search,
    origin: window.location.origin,
    injectedConfig: window.__OPENCLIENT_CONFIG__ ?? null,
    ssrBackendMode: pendingSsrState?.backendMode ?? null,
  });

  applyTheme(urlParams.get('theme') || DEFAULT_THEME_ID);
  const requestedTarget = urlParams.get('target');
  if (requestedTarget && cachedTargetConfig) {
    cachedTargetConfig = withTarget(cachedTargetConfig, requestedTarget);
  } else if (bootConfig.uiMode === 'tv' && cachedTargetConfig?.targetId === 'desktop-web') {
    cachedTargetConfig = withTarget(cachedTargetConfig, 'tizen');
  }

  await startWithMode(bootConfig.mode, bootConfig.serverUrl);
}

bootstrapBrowserApp().catch((err: unknown) => {
  const root = document.getElementById('app');
  if (root) root.textContent = `Bootstrap error: ${err instanceof Error ? err.message : String(err)}`;
  console.error(err);
});

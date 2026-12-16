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

import {
  resolveRuntimeBootConfig,
  type OpenClientRuntimeConfig,
} from './bootstrap/runtimeConfig.ts';
import { createMediaApp } from './createMediaApp.ts';
import {
  applySsrInitialState,
  readSsrInitialState,
  type SsrInitialStatePayload,
} from './ssr/hydrateInitialState.ts';
import type { ComposedBackendAdapter, TargetConfig } from './types.ts';
import { mountMediaViews } from './views/index.ts';

declare global {
  interface Window {
    __OPENCLIENT_CONFIG__?: OpenClientRuntimeConfig;
  }
}

let unmountViews: (() => void) | null = null;
let stopApp: (() => void) | null = null;
let cachedTargetConfig: TargetConfig | null = null;
let pendingSsrState: SsrInitialStatePayload | null = null;
let activeMode = 'jellyfin';
let activeServerOverride: string | null = null;

function buildRuntimeTargetConfig(base: TargetConfig, nextTargetId: string): TargetConfig {
  const isTvOrConsole = ['tizen', 'webos', 'vidaa', 'playstation', 'xbox'].includes(nextTargetId);

  return {
    ...base,
    targetId: nextTargetId,
    deviceOverrides: {
      ...(base.deviceOverrides ?? {}),
      safeAreaInsetPx: isTvOrConsole ? 32 : 0,
    },
    featureFlags: {
      ...(base.featureFlags ?? {}),
      virtualKeyboard: isTvOrConsole,
    },
  };
}

function createSelectedBackend(
  mode: string,
  serverOverride: string | null,
): ComposedBackendAdapter {
  if (mode === 'jellyfin-live') {
    return createJellyfinBackendAdapter({
      serverUrl: serverOverride || 'http://localhost:8096',
    });
  }
  if (mode === 'ott-live') {
    return createStreamingOttBackendAdapter({
      baseUrl: serverOverride || 'https://api.ott.example.com',
    });
  }
  return createInMemoryBackendAdapter({
    flavor: mode === 'ott' ? 'ott' : 'jellyfin',
  });
}

async function startWithMode(
  mode: string,
  serverOverride: string | null = null,
  announceKind?: 'target' | 'backend',
): Promise<void> {
  if (unmountViews) unmountViews();
  if (stopApp) stopApp();
  if (!cachedTargetConfig) return;

  activeMode = mode;
  activeServerOverride = serverOverride;
  const backend = createSelectedBackend(mode, serverOverride);
  const app = createMediaApp({ targetConfig: cachedTargetConfig, backend });
  const handle = await app.boot();
  stopApp = handle.stop;

  if (pendingSsrState && pendingSsrState.backendMode === mode) {
    applySsrInitialState(app.store, pendingSsrState);
    if (document.documentElement) {
      document.documentElement.dataset['ssrHydrated'] = '1';
    }
    pendingSsrState = null;
  }

  const pres = applyDeviceTargetPresentation(app.deviceContext);
  if (announceKind === 'target') {
    app.store.dispatch('NOTIFICATION/PUSH', { message: `Device target: ${pres.summary}` });
  } else if (announceKind === 'backend') {
    app.store.dispatch('NOTIFICATION/PUSH', {
      message: `Switched source: ${mode === 'ott' ? 'Streaming OTT' : 'Jellyfin Server'}`,
    });
  }

  const root = document.getElementById('app');
  if (root) {
    unmountViews = mountMediaViews(app, root, {
      onSwitchBackend: (nextMode: string) => {
        void startWithMode(nextMode, null, 'backend');
      },
      onSwitchTarget: (nextTargetId: string) => {
        if (!cachedTargetConfig) return;
        cachedTargetConfig = buildRuntimeTargetConfig(cachedTargetConfig, nextTargetId);
        void startWithMode(activeMode, activeServerOverride, 'target');
      },
    });
  }

  const params = new URLSearchParams(window.location.search);
  if (params.get('a11y') === '1') {
    const report = runA11yAudit(document, { requireMainLandmark: true, includeShadowDom: true });
    let el = document.getElementById('openclient-a11y-report');
    if (!el) {
      el = document.createElement('pre');
      el.id = 'openclient-a11y-report';
      el.hidden = true;
      document.body.appendChild(el);
    }
    el.textContent = JSON.stringify(report);
  }
}

async function bootstrapBrowserApp(): Promise<void> {
  pendingSsrState = readSsrInitialState();
  if (pendingSsrState?.targetConfig) {
    cachedTargetConfig = pendingSsrState.targetConfig;
  } else {
    const targetUrl = resolveStaticAssetUrl('/release-target.json');
    const res = await fetch(targetUrl);
    if (!res.ok) {
      throw new Error(`Failed to load target manifest from ${targetUrl} (${res.status})`);
    }
    cachedTargetConfig = (await res.json()) as TargetConfig;
  }

  const injected = window.__OPENCLIENT_CONFIG__ ?? null;
  const bootConfig = resolveRuntimeBootConfig({
    search: window.location.search,
    origin: window.location.origin,
    injectedConfig: injected,
    ssrBackendMode: pendingSsrState?.backendMode ?? null,
  });
  const urlParams = new URLSearchParams(window.location.search);
  applyTheme(urlParams.get('theme') || DEFAULT_THEME_ID);

  const requestedTarget = urlParams.get('target');
  if (requestedTarget && cachedTargetConfig) {
    cachedTargetConfig = buildRuntimeTargetConfig(cachedTargetConfig, requestedTarget);
  } else if (bootConfig.uiMode === 'tv' && cachedTargetConfig && cachedTargetConfig.targetId === 'desktop-web') {
    cachedTargetConfig = buildRuntimeTargetConfig(cachedTargetConfig, 'tizen');
  }

  await startWithMode(bootConfig.mode, bootConfig.serverUrl);
}

bootstrapBrowserApp().catch((err: unknown) => {
  const root = document.getElementById('app');
  if (root) {
    root.textContent = `Bootstrap error: ${err instanceof Error ? err.message : String(err)}`;
  }
  console.error(err);
});

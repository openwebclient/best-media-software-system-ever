import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import {
  createInMemoryBackendAdapter,
  createJellyfinBackendAdapter,
  createStreamingOttBackendAdapter,
} from 'shared-browser-client-components';

import { createMediaApp } from './src/createMediaApp.js';
import { mountMediaViews } from './src/views/index.js';

let unmountViews = null;
let stopApp = null;
let cachedTargetConfig = null;

function createSelectedBackend(mode, serverOverride) {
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
  return createInMemoryBackendAdapter({ flavor: mode === 'ott' ? 'ott' : 'jellyfin' });
}

async function startWithMode(mode, serverOverride = null) {
  if (unmountViews) unmountViews();
  if (stopApp) stopApp();

  const backend = createSelectedBackend(mode, serverOverride);
  const app = createMediaApp({ targetConfig: cachedTargetConfig, backend });
  const handle = await app.boot();
  stopApp = handle.stop;

  unmountViews = mountMediaViews(app, document.getElementById('app'), {
    onSwitchBackend: (nextMode) => startWithMode(nextMode),
  });
}

async function bootstrapBrowserApp() {
  const targetUrl = resolveStaticAssetUrl('/release-target.json');
  const res = await fetch(targetUrl);
  if (!res.ok) {
    throw new Error(`Failed to load target manifest from ${targetUrl} (${res.status})`);
  }
  cachedTargetConfig = await res.json();

  const params = new URLSearchParams(window.location.search);
  const initialMode = params.get('backend') || 'jellyfin';
  const serverOverride = params.get('server') || null;
  await startWithMode(initialMode, serverOverride);
}

bootstrapBrowserApp().catch((err) => {
  const root = document.getElementById('app');
  if (root) {
    root.textContent = `Bootstrap error: ${err instanceof Error ? err.message : String(err)}`;
  }
  console.error(err);
});

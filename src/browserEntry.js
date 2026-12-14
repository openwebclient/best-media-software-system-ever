import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';

import { createMediaApp } from './src/createMediaApp.js';
import { mountMediaViews } from './src/views.js';

let unmountViews = null;
let stopApp = null;
let cachedTargetConfig = null;

async function startWithFlavor(flavor) {
  if (unmountViews) unmountViews();
  if (stopApp) stopApp();

  const backend = createInMemoryBackendAdapter({ flavor });
  const app = createMediaApp({ targetConfig: cachedTargetConfig, backend });
  const handle = await app.boot();
  stopApp = handle.stop;

  unmountViews = mountMediaViews(app, document.getElementById('app'), {
    onSwitchBackend: (nextFlavor) => startWithFlavor(nextFlavor),
  });
}

async function bootstrapBrowserApp() {
  const targetUrl = resolveStaticAssetUrl('/release-target.json');
  const res = await fetch(targetUrl);
  if (!res.ok) {
    throw new Error(`Failed to load target manifest from ${targetUrl} (${res.status})`);
  }
  cachedTargetConfig = await res.json();
  const initialFlavor =
    new URLSearchParams(window.location.search).get('backend') === 'ott' ? 'ott' : 'jellyfin';
  await startWithFlavor(initialFlavor);
}

bootstrapBrowserApp().catch((err) => {
  const root = document.getElementById('app');
  if (root) {
    root.textContent = `Bootstrap error: ${err instanceof Error ? err.message : String(err)}`;
  }
  console.error(err);
});

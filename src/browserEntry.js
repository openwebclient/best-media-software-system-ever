import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';

import { createMediaApp } from './src/createMediaApp.js';
import { mountMediaViews } from './src/views.js';

async function bootstrapBrowserApp() {
  const targetUrl = resolveStaticAssetUrl('/release-target.json');
  const res = await fetch(targetUrl);
  if (!res.ok) {
    throw new Error(`Failed to load target manifest from ${targetUrl} (${res.status})`);
  }
  const targetConfig = await res.json();

  const app = createMediaApp({ targetConfig });
  await app.boot();
  mountMediaViews(app, document.getElementById('app'));

  window.addEventListener('keydown', (e) => {
    app.inputManager.handleKeyEvent(e);
  });
  window.addEventListener('pointermove', () => {
    app.inputManager.handlePointerActivity();
  });
}

bootstrapBrowserApp().catch((err) => {
  const root = document.getElementById('app');
  if (root) {
    root.textContent = `Bootstrap error: ${err instanceof Error ? err.message : String(err)}`;
  }
  console.error(err);
});

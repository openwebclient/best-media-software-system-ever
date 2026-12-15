import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { createTargetConfigFixture } from '../../__tests__/fixtures.mjs';
import { createMediaApp } from '../../createMediaApp.ts';
import { selectSelectedItem } from '../../selectors/index.ts';
import {
  applySsrInitialState,
  createEdgeFetchHandler,
  createSsrHttpServer,
  readSsrInitialState,
  renderSsrRoute,
} from '../index.ts';

function extractInitialStateJson(html) {
  const match = /window\.__OPENCLIENT_INITIAL_STATE__=([\s\S]*?);<\/script>/.exec(html);
  assert.ok(match?.[1], 'Expected serialized window.__OPENCLIENT_INITIAL_STATE__ script');
  return JSON.parse(match[1]);
}

describe('SSR Route Renderer, Edge Fetch Handler, Node HTTP Server & Hydration', () => {
  it('renders SEO-indexed HTML for /, /items/:id, /watch/:id, 404 routes, RTL, and XSS-safe state', async () => {
    const backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
    const feed = await backend.catalog.getHomeFeed();
    const sampleItem = feed.hero || feed.rails[0]?.items[0];
    assert.ok(sampleItem, 'Expected at least one sample item from in-memory backend');
    const targetConfig = createTargetConfigFixture();

    const home = await renderSsrRoute({
      urlPath: '/pr-42/',
      basePath: '/pr-42/',
      origin: 'https://media.example.com',
      backend,
      targetConfig,
      lang: 'ar-SA',
      themeId: 'midnight',
    });
    assert.equal(home.status, 200);
    assert.equal(home.headers['x-openclient-ssr'], '1');
    assert.ok(home.html.includes('lang="ar-SA" dir="rtl"'));
    assert.ok(home.html.includes('<base href="/pr-42/" />'));
    assert.ok(home.html.includes('"@type":"WebSite"'));
    assert.ok(home.html.includes('<style id="openclient-ssr-theme">'));

    const details = await renderSsrRoute({
      urlPath: `/items/${encodeURIComponent(sampleItem.id)}`,
      origin: 'https://media.example.com',
      backend,
      targetConfig,
    });
    assert.equal(details.status, 200);
    assert.ok(details.html.includes('"@type":"TVSeries"'));
    assert.ok(details.html.includes(`<meta property="og:title" content="${sampleItem.title}`));
    assert.ok(details.html.includes(`<link rel="canonical" href="https://media.example.com/items/${sampleItem.id}" />`));

    const watch = await renderSsrRoute({
      urlPath: `/watch/${encodeURIComponent(sampleItem.id)}`,
      origin: 'https://media.example.com',
      backend,
      targetConfig,
    });
    assert.equal(watch.status, 200);
    assert.ok(watch.html.includes('"@type":"VideoObject"'));
    assert.ok(watch.html.includes(`Watch ${sampleItem.title}`));

    const missingBackend = {
      ...backend,
      catalog: { ...backend.catalog, async getItemDetails() { return null; } },
    };
    const missingItem = await renderSsrRoute({
      urlPath: '/items/does-not-exist-999',
      backend: missingBackend,
      targetConfig,
    });
    assert.equal(missingItem.status, 404);
    assert.equal(missingItem.headers['cache-control'], 'no-store');

    const unknownRoute = await renderSsrRoute({
      urlPath: '/unknown/not-a-route',
      backend,
      targetConfig,
    });
    assert.equal(unknownRoute.status, 404);

    // XSS escape check on hostile item payload
    const xssBackend = {
      ...backend,
      catalog: {
        ...backend.catalog,
        async getItemDetails() {
          return {
            ...sampleItem,
            id: 'xss-1',
            title: '</script><script>alert(1)</script>',
            synopsis: '<b>unsafe</b>',
          };
        },
      },
    };
    const xssRes = await renderSsrRoute({
      urlPath: '/items/xss-1',
      backend: xssBackend,
      targetConfig,
    });
    assert.equal(xssRes.status, 200);
    assert.equal(xssRes.html.includes('<script>alert(1)</script>'), false);
    assert.ok(xssRes.html.includes('\\u003c/script\\u003e'));
  });

  it('hydrates ReactiveStore cleanly from serialized SSR state via readSsrInitialState + applySsrInitialState', async () => {
    const backend = createInMemoryBackendAdapter({ flavor: 'ott' });
    const feed = await backend.catalog.getHomeFeed();
    const targetItem = feed.rails[0]?.items[1] || feed.hero;
    assert.ok(targetItem);

    const ssr = await renderSsrRoute({
      urlPath: `/items/${encodeURIComponent(targetItem.id)}`,
      backend,
      targetConfig: createTargetConfigFixture(),
    });
    const parsed = extractInitialStateJson(ssr.html);
    const hydratedPayload = readSsrInitialState({ __OPENCLIENT_INITIAL_STATE__: parsed });
    assert.ok(hydratedPayload);
    assert.equal(hydratedPayload.backendMode, 'ott');
    assert.equal(hydratedPayload.catalog?.selectedItem?.id, targetItem.id);

    const app = createMediaApp({
      targetConfig: hydratedPayload.targetConfig,
      backend,
      runtimeGlobal: { location: { protocol: 'https:', pathname: `/items/${targetItem.id}` } },
    });
    const applied = applySsrInitialState(app.store, hydratedPayload);
    assert.equal(applied, true);
    assert.equal(selectSelectedItem(app.store.getState())?.id, targetItem.id);
    assert.equal(readSsrInitialState({}), null);
  });

  it('serves Web-Standard Edge Fetch Requests and live Node HTTP SSR + static asset requests with traversal guards', async () => {
    const targetConfig = createTargetConfigFixture();
    const edgeHandler = createEdgeFetchHandler({ targetConfig });
    const backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
    const feed = await backend.catalog.getHomeFeed();
    const item = feed.hero;
    assert.ok(item);

    const edgeRes = await edgeHandler(
      new Request(`https://edge.example.com/items/${encodeURIComponent(item.id)}?backend=jellyfin&theme=purple-haze`),
    );
    assert.equal(edgeRes.status, 200);
    assert.equal(edgeRes.headers.get('x-openclient-ssr'), '1');
    const edgeHtml = await edgeRes.text();
    assert.ok(edgeHtml.includes('"@type":"TVSeries"'));
    assert.ok(edgeHtml.includes('#9333ea'));

    const tmpDist = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-ssr-'));
    await fs.writeFile(path.join(tmpDist, 'probe.js'), 'export const ok = true;\n', 'utf8');
    const httpServer = createSsrHttpServer({ distDir: tmpDist, targetConfig });
    const { url } = await httpServer.listen(0);
    try {
      const homeRes = await fetch(`${url}/`);
      assert.equal(homeRes.status, 200);
      assert.ok((await homeRes.text()).includes('window.__OPENCLIENT_INITIAL_STATE__='));

      const itemRes = await fetch(`${url}/items/${encodeURIComponent(item.id)}`);
      assert.equal(itemRes.status, 200);
      assert.ok((await itemRes.text()).includes('"@type":"TVSeries"'));

      const assetRes = await fetch(`${url}/probe.js`);
      assert.equal(assetRes.status, 200);
      assert.ok(assetRes.headers.get('content-type')?.includes('text/javascript'));
      assert.ok((await assetRes.text()).includes('export const ok = true'));

      const traversalRes = await fetch(`${url}/..%2fpackage.json`);
      assert.equal(traversalRes.status === 403 || traversalRes.status === 404, true);
    } finally {
      await httpServer.close();
      await fs.rm(tmpDist, { recursive: true, force: true });
    }
  });
});

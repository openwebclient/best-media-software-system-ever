import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeMediaItem } from '@openwebclient/backend-contract';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { createTargetConfigFixture } from '#test-fixtures';
import { renderSsrRoute } from '../renderSsrRoute.ts';

describe('renderSsrRoute', () => {
  it('should render SEO-indexed HTML for /, static routes, /details/:id, /player/:id, RTL locales, 404s, and XSS-escaped payloads', async () => {
    const backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
    const feed = await backend.catalog.getHomeFeed();
    const sampleItem = feed.hero || feed.rails[0]?.items[0];
    assert.ok(sampleItem);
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
    assert.ok(home.html.includes('type="importmap"'));

    const browse = await renderSsrRoute({
      urlPath: '/browse?sort=pop',
      origin: 'https://media.example.com/',
      backend,
      targetConfig,
      lang: 'he-IL',
      includeBrowserImportMap: false,
    });
    assert.equal(browse.status, 200);
    assert.ok(browse.html.includes('lang="he-IL" dir="rtl"'));
    assert.ok(browse.html.includes('Browse Catalog'));
    assert.equal(browse.html.includes('type="importmap"'), false);

    const details = await renderSsrRoute({ urlPath: `/details/${encodeURIComponent(sampleItem.id)}`, origin: 'https://media.example.com', backend, targetConfig });
    assert.equal(details.status, 200);
    assert.ok(details.html.includes('"@type":"TVSeries"'));
    assert.ok(details.html.includes(`<meta property="og:title" content="${sampleItem.title}`));
    assert.ok(details.html.includes(`<link rel="canonical" href="https://media.example.com/details/${sampleItem.id}" />`));

    const watch = await renderSsrRoute({ urlPath: `/player/${encodeURIComponent(sampleItem.id)}`, origin: 'https://media.example.com', backend, targetConfig });
    assert.equal(watch.status, 200);
    assert.ok(watch.html.includes('"@type":"VideoObject"'));
    assert.ok(watch.html.includes(`Watch ${sampleItem.title}`));

    const minimalRes = await renderSsrRoute({
      urlPath: '/details/min-1',
      origin: 'https://media.example.com',
      backend: {
        ...backend,
        catalog: {
          ...backend.catalog,
          async getItemDetails() {
            return normalizeMediaItem({ id: 'min-1', title: 'Minimal & "Quoted"', kind: 'MOVIE', genres: [], synopsis: '' });
          },
        },
      },
      targetConfig,
    });
    assert.equal(minimalRes.status, 200);
    assert.ok(minimalRes.html.includes('https://media.example.com/images/min-1.jpg'));
    assert.ok(minimalRes.html.includes('Minimal &amp; &quot;Quoted&quot;'));

    const missingItem = await renderSsrRoute({
      urlPath: '/details/does-not-exist-999',
      backend: { ...backend, catalog: { ...backend.catalog, async getItemDetails() { throw new Error('upstream timeout'); } } },
      targetConfig,
    });
    assert.equal(missingItem.status, 404);
    assert.equal(missingItem.headers['cache-control'], 'no-store');
    assert.equal((await renderSsrRoute({ urlPath: '/unknown/not-a-route', backend, targetConfig })).status, 404);

    const xssRes = await renderSsrRoute({
      urlPath: '/details/xss-1',
      backend: {
        ...backend,
        catalog: {
          ...backend.catalog,
          async getItemDetails() {
            return { ...sampleItem, id: 'xss-1', title: '</script><script>alert(1)</script>', synopsis: '<b>unsafe</b>' };
          },
        },
      },
      targetConfig,
    });
    assert.equal(xssRes.status, 200);
    assert.equal(xssRes.html.includes('<script>alert(1)</script>'), false);
    assert.ok(xssRes.html.includes('\\u003c/script\\u003e'));
  });
});

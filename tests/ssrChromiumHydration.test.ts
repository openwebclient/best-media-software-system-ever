import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { findSystemChromeExecutable } from '@build-once-spa/deploy-cli';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { createSsrHttpServer } from '../src/ssr/index.ts';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

interface A11yReport {
  passed: boolean;
  shadowRootsVisited: number;
  violations: unknown[];
}

function isA11yReport(value: unknown): value is A11yReport {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, 'passed') === 'boolean' &&
    typeof Reflect.get(value, 'shadowRootsVisited') === 'number' &&
    Array.isArray(Reflect.get(value, 'violations'))
  );
}

function extractA11yReport(html: string): A11yReport {
  const match = /<pre[^>]*id="openclient-a11y-report"[^>]*>([\s\S]*?)<\/pre>/i.exec(html);
  assert.ok(match?.[1], 'Expected live Shadow-DOM #openclient-a11y-report after SSR hydration');
  const raw = match[1]
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
  const parsed: unknown = JSON.parse(raw);
  assert.ok(isA11yReport(parsed), 'Expected valid Shadow-DOM a11y report JSON');
  return parsed;
}

describe('Live Headless Chromium SSR -> Client Hydration Verification', () => {
  it('should hydrate SSR /items/:id HTML into live Web Components with SEO title/meta tags, rendered DOM state, and 0 WCAG errors across desktop & mobile viewports', async (t) => {
    const chromeBin = findSystemChromeExecutable();
    if (!chromeBin) {
      t.skip('No system Chrome/Chromium available for SSR hydration E2E check');
      return;
    }

    const distDir = path.join(REPO_ROOT, 'dist');
    try {
      await fs.access(path.join(distDir, 'browserEntry.js'));
    } catch {
      t.skip('dist/ not built yet — run `npm run build` before SSR Chromium hydration E2E');
      return;
    }

    const targetConfig = JSON.parse(
      await fs.readFile(path.join(REPO_ROOT, 'targets', 'desktop-web.json'), 'utf8'),
    );
    const backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
    const feed = await backend.catalog.getHomeFeed();
    const targetItem = feed.rails[0]?.items[1] || feed.hero;
    assert.ok(targetItem);

    const tmpProfile = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-ssr-chrome-'));
    const server = createSsrHttpServer({ distDir, targetConfig });
    const { url } = await server.listen(0);
    try {
      const targetUrl = `${url}/items/${encodeURIComponent(targetItem.id)}?a11y=1`;

      for (const viewport of ['1440,900', '390,844']) {
        const { stdout: dom } = await execFileAsync(chromeBin, [
          '--headless=new',
          '--no-sandbox',
          '--disable-gpu',
          '--no-first-run',
          '--disable-background-networking',
          `--user-data-dir=${tmpProfile}`,
          `--window-size=${viewport}`,
          '--virtual-time-budget=2500',
          '--dump-dom',
          targetUrl,
        ], { maxBuffer: 10 * 1024 * 1024, timeout: 25_000 });

        assert.ok(dom.includes('"@type":"TVSeries"'), 'Expected SSR JSON-LD TVSeries schema in DOM');
        assert.match(dom, /<title>[^<]+<\/title>/i, 'Expected populated SEO <title> element');
        assert.match(dom, /<meta[^>]+name="description"/i, 'Expected SEO <meta name="description"> tag');
        assert.match(dom, /<meta[^>]+property="og:title"/i, 'Expected OpenGraph og:title meta tag');
        assert.match(dom, /<link[^>]+rel="canonical"/i, 'Expected SEO canonical link tag');
        assert.ok(dom.includes('id="openclient-ssr-theme"'), 'Expected SSR theme style block in DOM');
        assert.ok(dom.includes('data-ssr-hydrated="1"'), 'Expected browserEntry.js to hydrate SSR initial state');
        assert.ok(dom.includes('<sbc-side-nav'), 'Expected hydrated sbc-side-nav component');
        assert.ok(dom.includes('<sbc-content-details'), 'Expected hydrated sbc-content-details view for /items/:id');
        assert.ok(dom.includes(targetItem.title), `Expected hydrated DOM to render SSR item title "${targetItem.title}"`);
        assert.ok(dom.includes(`"route": "/items/${targetItem.id}"`), 'Expected hydrated diagnostics to reflect /items/:id route');

        const report = extractA11yReport(dom);
        assert.equal(report.passed, true, `Hydrated SSR /items/:id failed WCAG at ${viewport}: ${JSON.stringify(report.violations)}`);
        assert.ok(report.shadowRootsVisited >= 2, `Expected Shadow-DOM audit traversal at ${viewport}`);
      }
    } finally {
      await server.close();
      await fs.rm(tmpProfile, { recursive: true, force: true });
    }
  });
});

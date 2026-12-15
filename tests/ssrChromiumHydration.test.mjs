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

function extractA11yReport(html) {
  const match = /<pre[^>]*id="openclient-a11y-report"[^>]*>([\s\S]*?)<\/pre>/i.exec(html);
  assert.ok(match?.[1], 'Expected live Shadow-DOM #openclient-a11y-report after SSR hydration');
  const raw = match[1]
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
  return JSON.parse(raw);
}

describe('Live Headless Chromium SSR -> Client Hydration Verification', () => {
  it('hydrates SSR /items/:id HTML into live Web Components with SEO metadata and 0 Shadow-DOM WCAG errors', async (t) => {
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
      const { stdout: dom } = await execFileAsync(chromeBin, [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--no-first-run',
        '--disable-background-networking',
        `--user-data-dir=${tmpProfile}`,
        '--window-size=1440,900',
        '--virtual-time-budget=2500',
        '--dump-dom',
        targetUrl,
      ], { maxBuffer: 10 * 1024 * 1024, timeout: 25_000 });

      assert.ok(dom.includes('"@type":"TVSeries"'), 'Expected SSR JSON-LD TVSeries schema in DOM');
      assert.ok(dom.includes('id="openclient-ssr-theme"'), 'Expected SSR theme style block in DOM');
      assert.ok(dom.includes('data-ssr-hydrated="1"'), 'Expected browserEntry.js to hydrate SSR initial state');
      assert.ok(dom.includes('<sbc-side-nav'), 'Expected hydrated sbc-side-nav component');
      assert.ok(dom.includes('<sbc-content-details'), 'Expected hydrated sbc-content-details view for /items/:id');
      assert.ok(dom.includes(targetItem.title), `Expected hydrated DOM to render SSR item title "${targetItem.title}"`);

      const report = extractA11yReport(dom);
      assert.equal(report.passed, true, `Hydrated SSR /items/:id failed WCAG: ${JSON.stringify(report.violations)}`);
      assert.ok(report.shadowRootsVisited >= 2, 'Expected Shadow-DOM audit traversal after hydration');
    } finally {
      await server.close();
      await fs.rm(tmpProfile, { recursive: true, force: true });
    }
  });
});

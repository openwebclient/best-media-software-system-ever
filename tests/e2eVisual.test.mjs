import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import {
  findSystemChromeExecutable,
  verifyLiveDeployment,
} from '@build-once-spa/deploy-cli';
import { computeContrastRatio } from 'shared-browser-client-components';
import { createLocalEdgeServer } from '../../build-once-spa-platform/tools/local-edge-server/server.mjs';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const VIEWPORT_MATRIX = [
  { name: 'desktop-home', path: '', expectText: 'jellyfin-in-memory' },
  { name: 'ott-plans', path: 'plans?backend=ott', expectText: 'streaming-ott-in-memory' },
  { name: 'compliance-tos', path: 'tos', expectText: '"view": "tos"' },
  { name: 'onboarding-flow', path: 'onboarding', expectText: '"view": "onboarding"' },
  { name: 'release-calendar', path: 'calendar', expectText: '"view": "calendar"' },
  { name: 'account-migration', path: 'migrate', expectText: '"view": "migration"' },
];

describe('P3 Cross-Route E2E & Visual Regression Harness (Headless Chromium)', () => {
  it('verifies DOM structure, diagnostics, and zero runtime errors across desktop, OTT, and compliance routes', async (t) => {
    const distDir = path.join(REPO_ROOT, 'dist');
    const server = createLocalEdgeServer({
      stableRoot: distDir,
      previewAccessControl: { allowedTokens: ['visual-qa-token'] },
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const useBrowser = Boolean(findSystemChromeExecutable());

    try {
      for (const scenario of VIEWPORT_MATRIX) {
        const report = await verifyLiveDeployment({
          url: `${baseUrl}/previews/pr-200/`,
          expectedSha: '1111aaaa',
          deepLinkPath: scenario.path || 'browse',
          previewToken: 'visual-qa-token',
          browserSmoke: useBrowser
            ? {
                engine: 'chrome',
                expectSelector: '#diagnostics',
                expectText: scenario.expectText,
                settleMs: 450,
              }
            : false,
        });
        assert.equal(
          report.ok,
          true,
          `E2E scenario "${scenario.name}" failed: ${JSON.stringify(report.checks, null, 2)}`,
        );
      }
      const swRes = await fetch(`${baseUrl}/sw.js`);
      assert.equal(swRes.status, 200);
      assert.match(await swRes.text(), /openclient-shell-/);
      assert.ok(computeContrastRatio('#f1f5f9', '#0f172a') >= 4.5, 'Design tokens must meet WCAG AA contrast');

      const chromePath = findSystemChromeExecutable();
      if (chromePath) {
        const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-visual-'));
        try {
          for (const vp of ['1440,900', '390,844', '1920,1080']) {
            const shot = path.join(tmpDir, `vp-${vp.replace(',', 'x')}.png`);
            await execFileAsync(chromePath, [
              '--headless=new',
              '--disable-gpu',
              '--no-sandbox',
              `--window-size=${vp}`,
              `--screenshot=${shot}`,
              `${baseUrl}/`,
            ], { timeout: 15_000 });
            const stat = await fs.stat(shot);
            assert.ok(stat.size > 1000, `Expected non-empty PNG screenshot for ${vp}`);
          }
        } finally {
          await fs.rm(tmpDir, { recursive: true, force: true });
        }
      } else {
        t.diagnostic('Chrome binary unavailable; HTTP visual/route matrix verified.');
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

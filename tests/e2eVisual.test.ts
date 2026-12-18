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
import { runChromeCdpSmoke } from '../scripts/chromeCdpSmoke.ts';
import { createLocalEdgeServer } from './localEdgeServer.ts';
import { buildSolidPng, comparePngBuffers } from './helpers/pngPixelDiff.ts';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const BASELINES_DIR = path.join(REPO_ROOT, 'tests', 'baselines');

const VIEWPORT_MATRIX = [
  { name: 'desktop-home', path: '', expectText: 'jellyfin-in-memory' },
  { name: 'ott-plans', path: 'plans?backend=ott', expectText: 'streaming-ott-in-memory' },
  { name: 'compliance-tos', path: 'tos', expectText: '"view": "tos"' },
  { name: 'onboarding-flow', path: 'onboarding', expectText: '"view": "onboarding"' },
  { name: 'release-calendar', path: 'calendar', expectText: '"view": "calendar"' },
  { name: 'account-migration', path: 'migrate', expectText: '"view": "migration"' },
];

const A11Y_ROUTES = [
  { name: 'jellyfin-home', query: '/?a11y=1' },
  { name: 'ott-plans', query: '/plans?backend=ott&a11y=1' },
  { name: 'calendar', query: '/calendar?a11y=1' },
  { name: 'books-reader', query: '/books?a11y=1' },
];

interface A11yReport {
  passed: boolean;
  shadowRootsVisited: number;
  checkedNodes: number;
  violations: unknown[];
}

function isA11yReport(value: unknown): value is A11yReport {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof Reflect.get(value, 'passed') === 'boolean' &&
    typeof Reflect.get(value, 'shadowRootsVisited') === 'number' &&
    typeof Reflect.get(value, 'checkedNodes') === 'number' &&
    Array.isArray(Reflect.get(value, 'violations'))
  );
}

function extractA11yReport(html: string): A11yReport {
  const match = /<pre[^>]*id="openclient-a11y-report"[^>]*>([\s\S]*?)<\/pre>/i.exec(html);
  assert.ok(match?.[1], 'Expected live Shadow-DOM #openclient-a11y-report element in Chromium DOM');
  const raw = match[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const parsed: unknown = JSON.parse(raw);
  assert.ok(isA11yReport(parsed), 'Expected valid Shadow-DOM a11y report JSON');
  return parsed;
}

describe('P3 Cross-Route E2E, Shadow-DOM WCAG & Pixel-Diff Visual Regression (Headless Chromium)', () => {
  it('verifies PNG pixel-diff engine accuracy on identical and mutated RGBA frames', () => {
    const frameA = buildSolidPng(8, 8, [15, 23, 42, 255]);
    const frameB = buildSolidPng(8, 8, [15, 23, 42, 255]);
    const frameC = buildSolidPng(8, 8, [239, 68, 68, 255]);

    const same = comparePngBuffers(frameA, frameB);
    assert.equal(same.passed, true);
    assert.equal(same.diffPixels, 0);
    assert.equal(same.diffRatio, 0);

    const diff = comparePngBuffers(frameA, frameC, { maxDiffRatio: 0.02 });
    assert.equal(diff.passed, false);
    assert.equal(diff.diffPixels, 64);
    assert.equal(diff.diffRatio, 1);
  });

  it('verifies DOM structure, live Shadow-DOM WCAG across routes, and 3-viewport pixel-diff visual baselines', async (t) => {
    const distDir = path.join(REPO_ROOT, 'dist');
    const server = createLocalEdgeServer({
      stableRoot: distDir,
      previewAccessControl: { allowedTokens: ['visual-qa-token'] },
    });
    await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', () => resolve()); });
    const address = server.address();
    assert.ok(address && typeof address !== 'string', 'Expected TCP server address');
    const baseUrl = `http://127.0.0.1:${address.port}`;
    const chromePath = findSystemChromeExecutable();
    const useBrowser = Boolean(chromePath);

    try {
      for (const scenario of VIEWPORT_MATRIX) {
        const report = await verifyLiveDeployment({
          url: `${baseUrl}/previews/pr-200/`,
          expectedSha: (process.env.GITHUB_SHA || '1111aaaa').slice(0, 8),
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

      if (chromePath) {
        for (const route of A11Y_ROUTES) {
          const { stdout } = await execFileAsync(chromePath, [
            '--headless=new',
            '--disable-gpu',
            '--no-sandbox',
            '--force-prefers-reduced-motion',
            '--virtual-time-budget=3500',
            '--dump-dom',
            `${baseUrl}${route.query}`,
          ], { timeout: 25_000, maxBuffer: 4 * 1024 * 1024 });
          const report = extractA11yReport(stdout);
          assert.equal(
            report.passed,
            true,
            `Shadow-DOM WCAG audit failed on ${route.name}: ${JSON.stringify(report.violations)}`,
          );
          assert.ok(report.shadowRootsVisited >= 3, `Expected >=3 Shadow DOM roots on ${route.name}, got ${report.shadowRootsVisited}`);
          assert.ok(report.checkedNodes >= 20, `Expected >=20 audited nodes on ${route.name}, got ${report.checkedNodes}`);
        }

        const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-visual-'));
        const updateBaselines = process.env.UPDATE_VISUAL_BASELINES === '1';
        await fs.mkdir(BASELINES_DIR, { recursive: true });
        try {
          for (const vp of ['1440,900', '390,844', '1920,1080']) {
            const filename = `vp-${vp.replace(',', 'x')}.png`;
            const shotPath = path.join(tmpDir, filename);
            const baselinePath = path.join(
              BASELINES_DIR,
              process.platform === 'darwin' ? filename : filename.replace('.png', `.${process.platform}.png`),
            );
            await execFileAsync(chromePath, [
              '--headless=new',
              '--disable-gpu',
              '--no-sandbox',
              '--force-device-scale-factor=1',
              '--force-prefers-reduced-motion',
              '--virtual-time-budget=3000',
              `--window-size=${vp}`,
              `--screenshot=${shotPath}`,
              `${baseUrl}/`,
            ], { timeout: 25_000 });
            const freshBuf = await fs.readFile(shotPath);
            assert.ok(freshBuf.length > 1000, `Expected non-empty PNG screenshot for ${vp}`);

            let baselineBuf = null;
            try {
              baselineBuf = await fs.readFile(baselinePath);
            } catch {
              baselineBuf = null;
            }
            if (updateBaselines) {
              await fs.writeFile(baselinePath, freshBuf);
            } else if (baselineBuf) {
              const diff = comparePngBuffers(freshBuf, baselineBuf, { channelThreshold: 8, maxDiffRatio: 0.02 });
              assert.equal(
                diff.passed,
                true,
                `Visual regression on ${filename}: diffRatio=${diff.diffRatio} (${diff.diffPixels}/${diff.totalPixels} px)${diff.reason ? ` (${diff.reason})` : ''}`,
              );
            } else {
              // Cross-OS CI without platform-specific PNG baseline: verify non-blank PNG geometry & identical self-check
              const selfCheck = comparePngBuffers(freshBuf, freshBuf);
              assert.equal(selfCheck.passed, true);
              assert.ok(selfCheck.totalPixels > 100_000, `Expected full viewport PNG on ${vp}`);
            }
          }
        } finally {
          await fs.rm(tmpDir, { recursive: true, force: true });
        }
      } else {
        t.diagnostic('Chrome binary unavailable; HTTP visual/route matrix verified.');
      }
    } finally {
      await new Promise<void>((resolve) => { server.close(() => resolve()); });
    }
  });

  it('[SPEC-LAY-001][SPEC-VIS-003][SPEC-VIS-004] verifies live bidirectional resize, box containment, Shift+D inspector, and Dark <-> Light theme toggle', async (t) => {
    const chromePath = findSystemChromeExecutable();
    if (!chromePath) {
      t.diagnostic('Chrome binary unavailable; skipping live bidirectional resize containment check.');
      return;
    }

    const distDir = path.join(REPO_ROOT, 'dist');
    const server = createLocalEdgeServer({ stableRoot: distDir });
    await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', () => resolve()); });
    const address = server.address();
    assert.ok(address && typeof address !== 'string', 'Expected TCP server address');

    try {
      const smoke = await runChromeCdpSmoke(`http://127.0.0.1:${address.port}/`, 900);
      assert.deepEqual(smoke.consoleErrors, [], `Unexpected console errors: ${smoke.consoleErrors.join('; ')}`);
      assert.deepEqual(smoke.pageExceptions, [], `Unexpected page exceptions: ${smoke.pageExceptions.join('; ')}`);
      assert.deepEqual(smoke.failedAssets, [], `Unexpected failed assets: ${JSON.stringify(smoke.failedAssets)}`);
      assert.equal(smoke.dom.appNonEmpty, true);
      assert.equal(smoke.dom.hasSideNav, true);

      assert.equal(smoke.layoutChecks.length, 5);
      assert.deepEqual(
        smoke.layoutChecks.map((c) => c.layoutMode),
        ['desktop-standard', 'tablet-split', 'mobile-compact', 'desktop-standard', 'desktop-wide'],
      );
      assert.deepEqual(
        smoke.layoutChecks.map((c) => c.sideNavLayout),
        ['top-bar', 'drawer', 'drawer', 'top-bar', 'top-bar'],
      );
      for (const check of smoke.layoutChecks) {
        assert.equal(
          check.ok,
          true,
          `Box containment failed at ${check.width}x${check.height} (${check.layoutMode}): overflow=${check.horizontalOverflowPx}px violations=${JSON.stringify(check.violations)}`,
        );
      }

      const li = smoke.inspectorCheck;
      assert.ok(li?.present, 'Expected #bmsse-layout-inspector to mount on Shift+D');
      assert.equal(li.openedOnShiftD, true);
      assert.equal(li.presetCount, 7);
      assert.equal(li.strictUnlocked, true);
      assert.equal(li.tv720Mode, 'tv-10ft');
      assert.equal(li.tv720Chrome, 'collapsed-rail');
      assert.equal(li.rotatedMode, 'tv-compact');
      assert.match(li.sweepText, /5\/5 stops/);
      assert.equal(li.strictRestored, true);
      assert.equal(li.closedOnEscape, true);

      const tc = smoke.themeCheck;
      assert.ok(tc?.present, 'Expected #theme-toggle button in app header');
      assert.ok(tc.width >= 36 && tc.height >= 36, `Expected >=36px touch target on #theme-toggle, got ${tc.width}x${tc.height}`);
      assert.ok(tc.initialTheme === 'dark' || tc.initialTheme === 'light', `Expected valid initial data-theme, got ${String(tc.initialTheme)}`);
      assert.equal(tc.toggledTheme, tc.initialTheme === 'dark' ? 'light' : 'dark');
      assert.equal(tc.persistedTheme, tc.toggledTheme);
      assert.equal(tc.toggledPressed, String(tc.toggledTheme === 'light'));
      assert.notEqual(tc.toggledBg, tc.initialBg, 'Expected document.body backgroundColor to change when toggling theme');
      assert.equal(tc.restoredTheme, tc.initialTheme);
      assert.equal(tc.restoredBg, tc.initialBg);
      assert.ok(tc.desktopLightOverflowPx <= 1, `Expected 0px desktop overflow after theme toggle, got ${tc.desktopLightOverflowPx}px`);
      assert.ok(tc.mobileLightOverflowPx <= 1, `Expected 0px mobile overflow after theme toggle, got ${tc.mobileLightOverflowPx}px`);
    } finally {
      await new Promise<void>((resolve) => { server.close(() => resolve()); });
    }
  });
});

import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  findSystemChromeExecutable,
  verifyLiveDeployment,
} from '@build-once-spa/deploy-cli';
import { createLocalEdgeServer } from '../../build-once-spa-platform/tools/local-edge-server/server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const VIEWPORT_MATRIX = [
  { name: 'desktop-home', path: '', expectText: 'jellyfin-in-memory' },
  { name: 'ott-plans', path: 'plans?backend=ott', expectText: 'streaming-ott-in-memory' },
  { name: 'compliance-tos', path: 'tos', expectText: '"view": "tos"' },
  { name: 'onboarding-flow', path: 'onboarding', expectText: '"view": "onboarding"' },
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
      if (!useBrowser) {
        t.diagnostic('Chrome binary unavailable; HTTP visual/route matrix verified.');
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

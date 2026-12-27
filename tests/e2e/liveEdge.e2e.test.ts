import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  findSystemChromeExecutable,
  verifyLiveDeployment,
} from '@build-once-spa/deploy-cli';

import { createLocalEdgeServer } from "../localEdgeServer.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

describe('Live Edge Preview E2E (CloudFront+S3 Simulator & Headless Chromium)', () => {
  it('verifies happy and sad paths under BOTH Jellyfin DI and OTT DI on gated local PR preview', async (t) => {
  const distDir = path.join(REPO_ROOT, 'dist');
  const server = createLocalEdgeServer({
    stableRoot: distDir,
    previewAccessControl: { allowedTokens: ['media-qa-secret'] },
  });
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', () => resolve()); });
  const address = server.address();
  assert.ok(address && typeof address !== 'string', 'Expected TCP server address');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // Sad paths: unauthorized 403, missing static asset 404, and SHA mismatch catch
    const denied = await fetch(`${baseUrl}/previews/pr-142/`);
    assert.equal(denied.status, 403);

    const missingAsset = await fetch(`${baseUrl}/nonexistent-chunk.js`);
    assert.equal(missingAsset.status, 404);

    const shaMismatch = await verifyLiveDeployment({
      url: `${baseUrl}/previews/pr-142/`,
      expectedSha: 'deadbeef',
      previewToken: 'media-qa-secret',
    });
    assert.equal(shaMismatch.ok, false);

    // Happy paths: live headless Chromium CDP verification on BOTH Jellyfin DI and OTT DI
    const useBrowser = Boolean(findSystemChromeExecutable());

    const jfReport = await verifyLiveDeployment({
      url: `${baseUrl}/previews/pr-142/`,
      expectedSha: (process.env['GITHUB_SHA'] || '1111aaaa').slice(0, 8),
      deepLinkPath: 'details/feature-001',
      previewToken: 'media-qa-secret',
      browserSmoke: useBrowser
        ? {
            engine: 'chrome',
            expectSelector: '#diagnostics',
            expectText: 'jellyfin-in-memory',
            settleMs: 500,
          }
        : false,
    });
    assert.equal(jfReport.ok, true, JSON.stringify(jfReport.checks, null, 2));

    const ottReport = await verifyLiveDeployment({
      url: `${baseUrl}/previews/pr-142/`,
      expectedSha: (process.env['GITHUB_SHA'] || '1111aaaa').slice(0, 8),
      deepLinkPath: 'details/feature-001?backend=ott',
      previewToken: 'media-qa-secret',
      browserSmoke: useBrowser
        ? {
            engine: 'chrome',
            expectSelector: '#diagnostics',
            expectText: 'streaming-ott-in-memory',
            settleMs: 500,
          }
        : false,
    });
    assert.equal(ottReport.ok, true, JSON.stringify(ottReport.checks, null, 2));

    if (!useBrowser) {
      t.diagnostic('Chrome binary unavailable; HTTP smoke checks verified.');
    }
  } finally {
    await new Promise<void>((resolve) => { server.close(() => resolve()); });
  }
  });
});

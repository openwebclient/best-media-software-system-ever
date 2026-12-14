import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildDeployPlan,
  checkRepoQualityContract,
  findSystemChromeExecutable,
  verifyLiveDeployment,
} from '@build-once-spa/deploy-cli';

import { createMediaApp } from '../src/index.js';
import { composeTargetRelease } from '../src/release/composeRelease.js';
import { createLocalEdgeServer } from '../../build-once-spa-platform/tools/local-edge-server/server.mjs';
import viteConfig from '../vite.config.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

async function loadTarget(targetId) {
  return JSON.parse(
    await fs.readFile(path.join(REPO_ROOT, 'targets', `${targetId}.json`), 'utf8'),
  );
}

test('framework-agnostic & strict build-once-spa-platform delegation invariants hold', async () => {
  const pkg = JSON.parse(await fs.readFile(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };

  assert.equal('react' in allDeps, false);
  assert.equal('vue' in allDeps, false);
  assert.ok('shared-browser-client-components' in allDeps);
  assert.ok('@build-once-spa/runtime-base-path' in allDeps);
  assert.ok('@build-once-spa/vite' in allDeps);
  assert.ok('@build-once-spa/cdk-spa-preview' in allDeps);
  assert.ok('@build-once-spa/deploy-cli' in allDeps);

  // Vite config directly consumes @build-once-spa/vite plugin
  assert.equal(viteConfig.plugins[0].name, 'build-once-spa-runtime-base-path');

  // Quality contract passes via @build-once-spa/deploy-cli
  const quality = await checkRepoQualityContract(REPO_ROOT);
  assert.equal(quality.ok, true, JSON.stringify(quality));

  // Deployment planning delegates to @build-once-spa/deploy-cli
  const plan = buildDeployPlan({
    mode: 'preview',
    distDir: 'dist',
    bucketName: 'media-bucket',
    prNumber: 77,
    siteUrl: 'https://media.example.com',
  });
  assert.equal(plan.targetUrl, 'https://media.example.com/previews/pr-77/');
});

test('staged async composer adapts cleanly across Desktop Browser, Packaged Tizen TV, and PlayStation Console', async () => {
  const desktopCfg = await loadTarget('desktop-web');
  const desktopEvents = [];
  const desktopApp = createMediaApp({
    targetConfig: desktopCfg,
    runtimeGlobal: {
      location: { protocol: 'https:', pathname: '/previews/pr-99/browse', search: '' },
    },
    telemetrySinks: [(ev) => desktopEvents.push(ev)],
  });
  const handle = await desktopApp.boot();
  assert.equal(desktopApp.getBootStages().length, 4);
  assert.equal(desktopApp.router.basePath, '/previews/pr-99');
  assert.equal(desktopApp.router.getCurrent().path, '/browse');

  const playState = desktopApp.playItem('feature-001');
  assert.equal(playState.hardwareConfig.maxBitrateKbps, 16000);
  assert.equal(desktopApp.router.getCurrent().path, '/watch/feature-001');
  assert.ok(desktopEvents.some((e) => e.eventName === 'playback:start'));
  handle.stop();

  // Packaged Tizen TV (file:// protocol -> ./ assets and low-memory bitrate cap)
  const tizenCfg = await loadTarget('tizen');
  const tizenApp = createMediaApp({
    targetConfig: tizenCfg,
    runtimeGlobal: {
      location: { protocol: 'file:', pathname: '/opt/usr/apps/media/index.html', hash: '#/' },
    },
  });
  await tizenApp.boot();
  assert.equal(tizenApp.deviceContext.packagedRuntime, true);
  assert.equal(tizenApp.resolveAsset('/release-target.json'), './release-target.json');
  assert.equal(tizenApp.playItem('series-002').hardwareConfig.maxBitrateKbps, 6000);

  // PlayStation console (gamepad modality + 40px safe area + search)
  const psCfg = await loadTarget('playstation');
  const psApp = createMediaApp({ targetConfig: psCfg });
  await psApp.boot();
  assert.equal(psApp.deviceContext.safeAreaInsetPx, 40);
  assert.equal(psApp.inputManager.getMode(), 'gamepad');
  const matches = psApp.searchCatalog('optics');
  assert.equal(matches.length, 1);
  assert.equal(matches[0].id, 'doc-005');
});

test('composeTargetRelease produces valid hosted and packaged Smart TV (.wgt / .ipk) releases', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-compose-'));
  try {
    const tizenRes = await composeTargetRelease({
      repoRoot: REPO_ROOT,
      targetId: 'tizen',
      outDir: path.join(tmpDir, 'tizen'),
      commitSha: 'aaaa1111bbbb2222',
      ref: 'release/tizen',
    });
    assert.deepEqual(tizenRes.packagingFiles, ['config.xml']);
    const configXml = await fs.readFile(path.join(tmpDir, 'tizen', 'config.xml'), 'utf8');
    assert.match(configXml, /org\.openclient\.media\.tizen/);
    const html = await fs.readFile(path.join(tmpDir, 'tizen', 'index.html'), 'utf8');
    assert.match(html, /__BUILD_ONCE_RESOLVE_ASSET__/);

    const webosRes = await composeTargetRelease({
      repoRoot: REPO_ROOT,
      targetId: 'webos',
      outDir: path.join(tmpDir, 'webos'),
      commitSha: 'aaaa1111bbbb2222',
      ref: 'release/webos',
    });
    assert.deepEqual(webosRes.packagingFiles, ['appinfo.json']);
    const appInfo = JSON.parse(await fs.readFile(path.join(tmpDir, 'webos', 'appinfo.json'), 'utf8'));
    assert.equal(appInfo.id, 'org.openclient.media.webos');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('composed media app renders cleanly on gated local CloudFront+S3 PR preview with headless Chromium smoke verification', async (t) => {
  const distDir = path.join(REPO_ROOT, 'dist');
  const server = createLocalEdgeServer({
    stableDistDir: distDir,
    previewAccessControl: { allowedTokens: ['media-qa-secret'] },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const useBrowser = Boolean(findSystemChromeExecutable());
    const report = await verifyLiveDeployment({
      url: `${baseUrl}/previews/pr-142/`,
      expectedSha: '1111aaaa',
      deepLinkPath: 'items/feature-001',
      previewToken: 'media-qa-secret',
      browserSmoke: useBrowser
        ? {
            engine: 'chrome',
            expectSelector: '#diagnostics',
            expectText: '/previews/pr-142',
            settleMs: 500,
          }
        : false,
    });
    assert.equal(report.ok, true, JSON.stringify(report.checks, null, 2));
    if (!useBrowser) {
      t.diagnostic('Chrome binary unavailable; HTTP smoke checks verified.');
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

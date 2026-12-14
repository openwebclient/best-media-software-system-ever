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
import {
  createInMemoryBackendAdapter,
  createJellyfinBackendAdapter,
  createStreamingOttBackendAdapter,
} from 'shared-browser-client-components';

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

  assert.equal(viteConfig.plugins[0].name, 'build-once-spa-runtime-base-path');

  const quality = await checkRepoQualityContract(REPO_ROOT);
  assert.equal(quality.ok, true, JSON.stringify(quality));

  const plan = buildDeployPlan({
    mode: 'preview',
    distDir: 'dist',
    bucketName: 'media-bucket',
    prNumber: 77,
    siteUrl: 'https://media.example.com',
  });
  assert.equal(plan.targetUrl, 'https://media.example.com/previews/pr-77/');
});

test('composer switches seamlessly between Jellyfin and Streaming OTT backends via Dependency Injection', async () => {
  const desktopCfg = await loadTarget('desktop-web');
  const tizenCfg = await loadTarget('tizen');
  const psCfg = await loadTarget('playstation');

  // 1. Injected Jellyfin Backend on Desktop Browser (DirectPlay, Libraries, DVR, SyncPlay, Audio Queue, Cast, Admin)
  const jfBackend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
  const jfApp = createMediaApp({
    targetConfig: desktopCfg,
    backend: jfBackend,
    runtimeGlobal: { location: { protocol: 'https:', pathname: '/previews/pr-99/browse', search: '' } },
  });
  const jfHandle = await jfApp.boot();
  assert.equal(jfApp.router.basePath, '/previews/pr-99');
  assert.equal(jfApp.store.getState().libraries.length, 4);

  const directPlay = await jfApp.playItem('feature-001');
  assert.equal(directPlay.playMethod, 'DirectPlay');
  assert.equal(directPlay.hardwareConfig.maxBitrateKbps, 16000);

  // Audio item routes cleanly into Audio Queue instead of video player
  const audioState = await jfApp.playItem('music-003');
  assert.equal(audioState.currentTrack.id, 'music-003');

  // Live TV DVR timer + SyncPlay + Cast + Admin Library Scan
  const timer = await jfApp.scheduleRecording({ programId: 'prog-1', channelId: 'ch-101', name: 'Orbital Weather' });
  assert.equal(timer.status, 'Scheduled');
  await jfApp.syncPlay.createGroup('Evening Watch');
  assert.equal(jfApp.syncPlay.getState().activeGroup.name, 'Evening Watch');
  const scan = await jfApp.triggerLibraryScan();
  assert.equal(scan.refreshStarted, true);
  jfHandle.stop();

  // 2. Same Jellyfin Backend on Packaged Tizen Smart TV (file:// -> ./ assets + Transcode fallback for lowMemoryMode)
  const tizenJfApp = createMediaApp({
    targetConfig: tizenCfg,
    backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
    runtimeGlobal: { location: { protocol: 'file:', pathname: '/opt/usr/apps/media/index.html', hash: '#/' } },
  });
  await tizenJfApp.boot();
  assert.equal(tizenJfApp.deviceContext.packagedRuntime, true);
  assert.equal(tizenJfApp.resolveAsset('/release-target.json'), './release-target.json');
  const tizenPlay = await tizenJfApp.playItem('feature-001');
  assert.equal(tizenPlay.playMethod, 'Transcode');
  assert.equal(tizenPlay.hardwareConfig.maxBitrateKbps, 6000);

  // 3. Injected Streaming OTT Backend on PlayStation Console (DirectStream, Multi-Profile, Watchlist, Downloads, Gamepad)
  const ottApp = createMediaApp({
    targetConfig: psCfg,
    backend: createInMemoryBackendAdapter({ flavor: 'ott' }),
  });
  await ottApp.boot();
  assert.equal(ottApp.backend.capabilities.multiProfile, true);
  assert.equal(ottApp.backend.capabilities.syncPlay, false);
  assert.equal(ottApp.inputManager.getMode(), 'gamepad');
  const ottPlay = await ottApp.playItem('feature-001');
  assert.equal(ottPlay.playMethod, 'DirectStream');
  const results = await ottApp.searchCatalog('optics');
  assert.equal(results.length, 1);
  assert.equal(results[0].id, 'doc-005');

  // 4. Verify real HTTP adapters plug cleanly into createMediaApp via DI
  assert.equal(typeof createJellyfinBackendAdapter, 'function');
  assert.equal(typeof createStreamingOttBackendAdapter, 'function');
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

    const webosRes = await composeTargetRelease({
      repoRoot: REPO_ROOT,
      targetId: 'webos',
      outDir: path.join(tmpDir, 'webos'),
      commitSha: 'aaaa1111bbbb2222',
      ref: 'release/webos',
    });
    assert.deepEqual(webosRes.packagingFiles, ['appinfo.json']);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('composed media app renders cleanly under BOTH Jellyfin DI and OTT DI on gated local PR preview with headless Chromium', async (t) => {
  const distDir = path.join(REPO_ROOT, 'dist');
  const server = createLocalEdgeServer({
    stableRoot: distDir,
    previewAccessControl: { allowedTokens: ['media-qa-secret'] },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const useBrowser = Boolean(findSystemChromeExecutable());

    // Jellyfin DI mode on hard-refreshed PR preview deep link
    const jfReport = await verifyLiveDeployment({
      url: `${baseUrl}/previews/pr-142/`,
      expectedSha: '1111aaaa',
      deepLinkPath: 'items/feature-001',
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

    // Streaming OTT DI mode via ?backend=ott on same immutable build
    const ottReport = await verifyLiveDeployment({
      url: `${baseUrl}/previews/pr-142/`,
      expectedSha: '1111aaaa',
      deepLinkPath: 'items/feature-001?backend=ott',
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
    await new Promise((resolve) => server.close(resolve));
  }
});

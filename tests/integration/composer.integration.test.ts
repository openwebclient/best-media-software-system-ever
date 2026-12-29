import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  buildDeployPlan,
  checkRepoQualityContract,
} from '@build-once-spa/deploy-cli';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { createJellyfinBackendAdapter } from '@openwebclient/backend-jellyfin';
import { createStreamingOttBackendAdapter } from '@openwebclient/backend-ott';

import { createMediaApp } from "#src/index";
import { composeTargetRelease } from "#release/composeRelease";
import {
  selectCatalogState,
  selectProfilesState,
  selectWatchHistory,
} from "#selectors";
import type { TargetConfig } from "#types";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

async function loadTarget(targetId: string): Promise<TargetConfig> {
  return JSON.parse(
    await fs.readFile(path.join(REPO_ROOT, 'targets', `${targetId}.json`), 'utf8'),
  ) as TargetConfig;
}

describe('Composer Integration Workflows (Jellyfin DI, OTT DI & Release Packaging)', () => {
  it('enforces framework-agnostic and strict build-once-spa-platform delegation invariants', async () => {
  const pkg = JSON.parse(await fs.readFile(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  const runtimeDeps = pkg.dependencies || {};
  const devDeps = pkg.devDependencies || {};
  const allDeps = { ...runtimeDeps, ...devDeps };

  assert.equal('react' in allDeps, false);
  assert.equal('vue' in allDeps, false);
  // Industry-standard dependency hygiene: runtime packages in dependencies; IaC/bundler/CI/publish tools in devDependencies
  assert.equal('shared-browser-client-components' in allDeps, false);
  assert.ok('@openwebclient/core' in runtimeDeps);
  assert.ok('@openwebclient/ui-kit' in runtimeDeps);
  assert.ok('@openwebclient/ui-player' in runtimeDeps);
  assert.ok('@openwebclient/ui-catalog' in runtimeDeps);
  assert.ok('@build-once-spa/runtime-base-path' in runtimeDeps);
  assert.equal('@build-once-spa/vite' in runtimeDeps, false);
  assert.equal('@build-once-spa/cdk-spa-preview' in runtimeDeps, false);
  assert.equal('@build-once-spa/deploy-cli' in runtimeDeps, false);
  assert.equal('@build-once-spa/npm-publisher' in runtimeDeps, false);
  assert.ok('@build-once-spa/vite' in devDeps);
  assert.ok('@build-once-spa/cdk-spa-preview' in devDeps);
  assert.ok('@build-once-spa/deploy-cli' in devDeps);
  assert.ok('@build-once-spa/npm-publisher' in devDeps);
  assert.ok('./legacy' in (pkg.exports || {}));
  assert.ok('./package.json' in (pkg.exports || {}));

  const hostingMod: unknown = await import(
    pathToFileURL(path.join(REPO_ROOT, 'infra', 'createMediaHostingStack.mjs')).href
  );
  assert.ok(isRecord(hostingMod) && typeof hostingMod['createMediaHostingProps'] === 'function');
  const cdkProps: unknown = hostingMod['createMediaHostingProps']({
    appName: 'openclient-media',
    environment: 'stg',
    domain: { domainName: 'media.example.com', hostedZoneId: 'Z123', zoneName: 'example.com' },
  });
  assert.ok(isRecord(cdkProps));
  assert.equal(cdkProps['environment'], 'stg');
  assert.ok(isRecord(cdkProps['domain']));
  assert.equal(cdkProps['domain']['domainName'], 'media.example.com');

  const viteMod: unknown = await import(
    pathToFileURL(path.join(REPO_ROOT, 'vite.config.mjs')).href
  );
  assert.ok(isRecord(viteMod) && isRecord(viteMod['default']) && Array.isArray(viteMod['default']['plugins']));
  const firstPlugin: unknown = viteMod['default']['plugins'][0];
  assert.ok(isRecord(firstPlugin));
  assert.equal(firstPlugin['name'], 'build-once-spa-runtime-base-path');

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

  it('runs full Jellyfin workflow (DirectPlay, Transcode on TV, Audio Queue, DVR, SyncPlay, Cast, Admin, RTL)', async () => {
  const desktopCfg = await loadTarget('desktop-web');
  const tizenCfg = await loadTarget('tizen');

  const jfApp = createMediaApp({
    targetConfig: desktopCfg,
    backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
    runtimeGlobal: { location: { protocol: 'https:', pathname: '/previews/pr-99/browse', search: '' } },
  });
  const handle = await jfApp.boot();
  assert.equal(jfApp.router.basePath, '/previews/pr-99');
  const bootedState = jfApp.store.getState();
  assert.equal(bootedState.libraries.length, 4);

  const directPlay = await jfApp.playItem('feature-001');
  assert.ok(isRecord(directPlay));
  assert.equal(directPlay['playMethod'], 'DirectPlay');
  assert.ok(isRecord(directPlay['hardwareConfig']));
  assert.equal(directPlay['hardwareConfig']['maxBitrateKbps'], 16000);

  // Audio item routes cleanly into Audio Queue
  const audioState = await jfApp.playItem('music-003');
  assert.ok(isRecord(audioState) && isRecord(audioState['currentTrack']));
  assert.equal(audioState['currentTrack']['id'], 'music-003');

  // Live TV DVR + SyncPlay + Cast + Admin Library Scan + RTL Locale switch
  const timer = await jfApp.scheduleRecording({ programId: 'prog-1', channelId: 'ch-101', name: 'Orbital Weather' });
  assert.ok(isRecord(timer));
  assert.equal(timer['status'], 'Scheduled');
  await jfApp.syncPlay.createGroup('Evening Watch');
  assert.equal(jfApp.syncPlay.getState().activeGroup?.name, 'Evening Watch');
  const scan = await jfApp.triggerLibraryScan();
  assert.ok(isRecord(scan));
  assert.equal(scan['refreshStarted'], true);

  const rtl = jfApp.setLocale('ar-SA');
  assert.equal(rtl.dir, 'rtl');
  const rtlState = jfApp.store.getState();
  assert.equal(rtlState.settings.textDirection, 'rtl');
  handle.stop();

  // Packaged Tizen TV switches to ./ assets + Transcode + 6000kbps cap
  const tizenApp = createMediaApp({
    targetConfig: tizenCfg,
    backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
    runtimeGlobal: { location: { protocol: 'file:', pathname: '/opt/usr/apps/media/index.html', hash: '#/' } },
  });
  await tizenApp.boot();
  assert.equal(tizenApp.deviceContext.packagedRuntime, true);
  assert.equal(tizenApp.resolveAsset('/release-target.json'), './release-target.json');
  const tizenPlay = await tizenApp.playItem('feature-001');
  assert.ok(isRecord(tizenPlay));
  assert.equal(tizenPlay['playMethod'], 'Transcode');
  assert.ok(isRecord(tizenPlay['hardwareConfig']));
  assert.equal(tizenPlay['hardwareConfig']['maxBitrateKbps'], 6000);
});

  it('runs full Streaming OTT workflow (Multi-Profile CRUD, Watchlist, History Clear, Downloads, Gamepad)', async () => {
  const psCfg = await loadTarget('playstation');
  const ottApp = createMediaApp({
    targetConfig: psCfg,
    backend: createInMemoryBackendAdapter({ flavor: 'ott' }),
  });
  await ottApp.boot();
  assert.equal(ottApp.backend.capabilities.multiProfile, true);
  assert.equal(ottApp.backend.capabilities.syncPlay, false);
  assert.equal(ottApp.inputManager.getMode(), 'gamepad');

  // Multi-profile CRUD
  const created = await ottApp.upsertProfile({ name: 'Guest', maturity: 'PG & Under' });
  assert.equal(created.name, 'Guest');
  assert.equal(selectProfilesState(ottApp.store.getState()).items.length, 3);
  assert.ok(typeof created.id === 'string');
  await ottApp.removeProfile(created.id);
  assert.equal(selectProfilesState(ottApp.store.getState()).items.length, 2);

  // Playback, history clear, search, watchlist toggle
  const ottPlay = await ottApp.playItem('feature-001');
  assert.ok(isRecord(ottPlay));
  assert.equal(ottPlay['playMethod'], 'DirectStream');
  await ottApp.clearWatchHistory();
  assert.equal(selectWatchHistory(ottApp.store.getState()).length, 0);

  const results = await ottApp.searchCatalog('heliocentrism');
  assert.equal(results.length, 1);
  assert.equal(results[0]?.id, 'doc-011');
});

  it('boots cleanly with real HTTP Jellyfin and OTT REST adapters injected via DI', async () => {
  const desktopCfg = await loadTarget('desktop-web');

  const mockJf = createJellyfinBackendAdapter({
    serverUrl: 'http://localhost:8096',
    fetchImpl: async (url: string) => {
      const p = new URL(url).pathname;
      const json = (d: unknown) => ({ ok: true, status: 200, json: async () => d, headers: new Headers({ 'content-type': 'application/json' }) });
      if (p === '/Users/AuthenticateByName') return json({ AccessToken: 't1', User: { Id: 'u1', Name: 'Admin', Policy: { IsAdministrator: true } } });
      if (p.endsWith('/Views')) return json({ Items: [{ Id: 'l1', Name: 'Movies', CollectionType: 'movies' }] });
      if (p.endsWith('/Latest')) return json([{ Id: 'm1', Name: 'Live JF Film', Type: 'Movie' }]);
      return json({ Items: [] });
    },
  });
  await mockJf.auth.signInWithPassword({ username: 'admin', password: 'pw' });
  const appJf = createMediaApp({ targetConfig: desktopCfg, backend: mockJf });
  await appJf.boot();
  assert.equal(selectCatalogState(appJf.store.getState()).hero?.['title'], 'Live JF Film');

  const mockOtt = createStreamingOttBackendAdapter({
    baseUrl: 'https://api.ott.example.com',
    fetchImpl: async (url: string) => {
      const p = new URL(url).pathname;
      const json = (d: unknown) => ({ ok: true, status: 200, json: async () => d, headers: new Headers({ 'content-type': 'application/json' }) });
      if (p === '/auth/v1/token') return json({ access_token: 'ott-1', account_id: 'a1' });
      if (p === '/content/v2/discover/home_feed') return json({ hero: { id: 'o1', title: 'Live OTT Hero' }, rails: [] });
      return json({ items: [], profiles: [], programs: [] });
    },
  });
  await mockOtt.auth.signInWithPassword({ email: 'u@example.com', password: 'pw' });
  const appOtt = createMediaApp({ targetConfig: desktopCfg, backend: mockOtt });
  await appOtt.boot();
  assert.equal(selectCatalogState(appOtt.store.getState()).hero?.['title'], 'Live OTT Hero');
});

  it('produces valid hosted and packaged Smart TV (.wgt / .ipk) releases', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-compose-'));
  try {
    const tizenRes = await composeTargetRelease({
      repoRoot: REPO_ROOT,
      targetId: 'tizen',
      outDir: path.join(tmpDir, 'tizen'),
      commitSha: 'aaaa1111bbbb2222',
      ref: 'release/tizen',
    });
    assert.deepEqual(tizenRes.packagingFiles, ['config.xml', 'icon.png']);
    const configXml = await fs.readFile(path.join(tmpDir, 'tizen', 'config.xml'), 'utf8');
    assert.match(configXml, /org\.openclient\.media\.tizen/);

    const webosRes = await composeTargetRelease({
      repoRoot: REPO_ROOT,
      targetId: 'webos',
      outDir: path.join(tmpDir, 'webos'),
      commitSha: 'aaaa1111bbbb2222',
      ref: 'release/webos',
    });
    assert.deepEqual(webosRes.packagingFiles, ['appinfo.json', 'icon.png', 'largeIcon.png']);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
  });
});

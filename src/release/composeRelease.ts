import fs from 'node:fs/promises';
import path from 'node:path';

import { stampVersionManifest } from '@build-once-spa/deploy-cli';
import { createViteRuntimeBootstrapScript } from '@build-once-spa/vite';
import { generateServiceWorkerSource } from 'shared-browser-client-components';

import { renderOpenClientConfigScript } from '../bootstrap/runtimeConfig.ts';
import type { TargetConfig } from '../types.ts';
import { buildComponentRegistryProvenance } from './componentRegistry.ts';
import { renderTizenConfigXml, renderWebosAppInfo } from './oemManifests.ts';

async function copyDir(src: string, dest: string): Promise<void> {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) await copyDir(srcPath, destPath);
    else await fs.copyFile(srcPath, destPath);
  }
}

/** Build inputs specifying the target profile, output directory, and Git version metadata for release composition. */
export interface ComposeTargetReleaseOptions {
  repoRoot?: string;
  targetId?: string;
  outDir?: string;
  commitSha?: string;
  ref?: string;
}

export async function composeTargetRelease({
  repoRoot,
  targetId,
  outDir,
  commitSha = process.env['GITHUB_SHA'] || '1111aaaa2222bbbb',
  ref = process.env['GITHUB_REF_NAME'] || 'main',
}: ComposeTargetReleaseOptions = {}) {
  if (!repoRoot || !targetId || !outDir) {
    throw new TypeError(
      'composeTargetRelease: config must contain repoRoot, targetId, and outDir',
    );
  }
  const targetFile = path.join(repoRoot, 'targets', `${targetId}.json`);
  const targetConfig = JSON.parse(await fs.readFile(targetFile, 'utf8')) as TargetConfig;

  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(outDir, { recursive: true });

  const rawHtml = await fs.readFile(path.join(repoRoot, 'public', 'index.html'), 'utf8');
  const bootstrapTag = `<script>${createViteRuntimeBootstrapScript()}</script>`;
  const html = rawHtml
    .replace('<!-- __BUILD_ONCE_BOOTSTRAP__ -->', bootstrapTag)
    .replace('<title>OpenClient Media — Composed Release</title>', `<title>${targetConfig.displayName}</title>`);
  await fs.writeFile(path.join(outDir, 'index.html'), html, 'utf8');

  const compiledRoot = path.join(repoRoot, 'dist-lib');
  const rawEntry = await fs.readFile(path.join(compiledRoot, 'browserEntry.js'), 'utf8');
  const browserEntry = rawEntry
    .replaceAll("'./bootstrap/runtimeConfig.js'", "'./src/bootstrap/runtimeConfig.js'")
    .replaceAll('"./bootstrap/runtimeConfig.js"', '"./src/bootstrap/runtimeConfig.js"')
    .replaceAll("'./createMediaApp.js'", "'./src/createMediaApp.js'")
    .replaceAll('"./createMediaApp.js"', '"./src/createMediaApp.js"')
    .replaceAll("'./ssr/hydrateInitialState.js'", "'./src/ssr/hydrateInitialState.js'")
    .replaceAll('"./ssr/hydrateInitialState.js"', '"./src/ssr/hydrateInitialState.js"')
    .replaceAll("'./views/index.js'", "'./src/views/index.js'")
    .replaceAll('"./views/index.js"', '"./src/views/index.js"');

  await fs.writeFile(path.join(outDir, 'browserEntry.js'), browserEntry, 'utf8');
  await fs.writeFile(path.join(outDir, 'openclient-config.js'), renderOpenClientConfigScript({}), 'utf8');
  await copyDir(compiledRoot, path.join(outDir, 'src'));

  const sbcDist = path.join(repoRoot, 'node_modules', 'shared-browser-client-components', 'dist-lib');
  await copyDir(sbcDist, path.join(outDir, 'vendor', 'shared-browser-client-components'));

  const runtimeDist = path.join(repoRoot, 'node_modules', '@build-once-spa', 'runtime-base-path', 'dist');
  await copyDir(runtimeDist, path.join(outDir, 'vendor', 'runtime-base-path'));

  const shakaCandidates = [
    path.join(repoRoot, 'node_modules', 'shaka-player', 'dist', 'shaka-player.compiled.js'),
    path.join(
      repoRoot, 'node_modules', 'shared-browser-client-components', 'node_modules',
      'shaka-player', 'dist', 'shaka-player.compiled.js',
    ),
  ];
  for (const candidate of shakaCandidates) {
    try {
      await fs.access(candidate);
      await fs.mkdir(path.join(outDir, 'vendor', 'shaka-player'), { recursive: true });
      await fs.copyFile(candidate, path.join(outDir, 'vendor', 'shaka-player', 'shaka-player.compiled.js'));
      break;
    } catch {
      // Try next resolution path
    }
  }

  const releaseMetadata = {
    ...targetConfig,
    componentRegistry: buildComponentRegistryProvenance({
      registryUrl: process.env['NPM_REGISTRY_URL'],
    }),
  };
  await fs.writeFile(path.join(outDir, 'release-target.json'), JSON.stringify(releaseMetadata, null, 2), 'utf8');

  const { manifest } = await stampVersionManifest(outDir, { commitSha, ref, appName: `bmsse-${targetId}` });
  const swSource = generateServiceWorkerSource({
    cacheVersion: manifest.releaseId,
    precacheUrls: ['./', './index.html', './browserEntry.js', './version.json'],
  });
  await fs.writeFile(path.join(outDir, 'sw.js'), swSource, 'utf8');

  const packagingFiles: string[] = [];
  if (targetConfig.packaging?.format === 'wgt') {
    await fs.writeFile(path.join(outDir, 'config.xml'), renderTizenConfigXml(targetConfig, manifest.releaseId), 'utf8');
    packagingFiles.push('config.xml');
  } else if (targetConfig.packaging?.format === 'ipk') {
    await fs.writeFile(path.join(outDir, 'appinfo.json'), renderWebosAppInfo(targetConfig, manifest.releaseId), 'utf8');
    packagingFiles.push('appinfo.json');
  }

  return { targetId, outDir, manifest, packagingFiles };
}

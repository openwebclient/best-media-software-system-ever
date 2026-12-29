import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

import { stampVersionManifest } from '@build-once-spa/deploy-cli';
import { transformAppShellHtml } from '@build-once-spa/runtime-base-path';
import { createViteRuntimeBootstrapScript } from '@build-once-spa/vite';

import { renderOpenClientConfigScript } from '../../src/app/bootstrap/runtimeConfig.ts';
import { resolveReleaseDefaults } from './config/index.ts';
import { buildComponentRegistryProvenance } from './componentRegistry.ts';
import {
  buildTvLauncherIconPng,
  parseTargetConfigFile,
  renderTizenConfigXml,
  renderWebosAppInfo,
} from './oemManifests.ts';
import { emitPwaReleaseAssets } from './pwaAssets.ts';

const execFileAsync = promisify(execFile);

/** Build inputs specifying the target profile, output directory, and Git version metadata for release composition. */
export interface ComposeTargetReleaseOptions {
  repoRoot?: string;
  targetId?: string;
  outDir?: string;
  commitSha?: string;
  ref?: string;
}

export const composeTargetRelease = async (options: ComposeTargetReleaseOptions = {}) => {
  const defaults = resolveReleaseDefaults({
    ...(options.commitSha !== undefined ? { commitSha: options.commitSha } : {}),
    ...(options.ref !== undefined ? { ref: options.ref } : {}),
  });
  const { repoRoot, targetId, outDir } = options;
  if (!repoRoot || !targetId || !outDir) {
    throw new TypeError('composeTargetRelease: config must contain repoRoot, targetId, and outDir');
  }
  const targetFile = path.join(repoRoot, 'targets', `${targetId}.json`);
  const targetConfig = parseTargetConfigFile(await fs.readFile(targetFile, 'utf8'), targetFile);

  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(outDir, { recursive: true });

  const rolldownBin = path.join(repoRoot, 'node_modules', '.bin', 'rolldown');
  const entrySource = path.join(repoRoot, 'dist-lib', 'src', 'main.js');
  const outBundle = path.join(outDir, 'browserEntry.js');
  const rolledEntry = path.join(outDir, 'main.js');

  await execFileAsync(rolldownBin, [entrySource, '-d', outDir, '-f', 'esm', '-p', 'browser', '-m']);

  const bundleBytes = await fs.readFile(rolledEntry);
  const bundleHash = createHash('sha256').update(bundleBytes).digest('hex').slice(0, 8);
  const hashedEntryName = `browserEntry.${bundleHash}.js`;
  await fs.rename(rolledEntry, outBundle);
  await fs.copyFile(outBundle, path.join(outDir, hashedEntryName));

  for (const file of await fs.readdir(outDir)) {
    if (!file.endsWith('.js') || file === 'main.js' || file === 'browserEntry.js' || file === hashedEntryName || file === 'sw.js') continue;
    const chunkPath = path.join(outDir, file);
    const content = await fs.readFile(chunkPath, 'utf8');
    if (content.includes('./main.js')) {
      await fs.writeFile(chunkPath, content.replaceAll('./main.js', `./${hashedEntryName}`), 'utf8');
    }
  }

  const rawHtml = await fs.readFile(path.join(repoRoot, 'public', 'index.html'), 'utf8');
  const baseHtml = rawHtml
    .replace('<!-- __BUILD_ONCE_BOOTSTRAP__ -->', `<script>${createViteRuntimeBootstrapScript()}</script>`)
    .replace('<title>OpenClient Media — Composed Release</title>', `<title>${targetConfig.displayName}</title>`)
    .replace("'browserEntry.js'", `'${hashedEntryName}'`);
  const html = transformAppShellHtml(baseHtml, {
    mode: 'delayed', delayMs: 180, rootSelector: '#app',
    label: targetConfig.displayName || 'OpenClient Media', accentColor: '#e50914',
  });
  await fs.writeFile(path.join(outDir, 'index.html'), html, 'utf8');
  await fs.writeFile(path.join(outDir, 'openclient-config.js'), renderOpenClientConfigScript({}), 'utf8');

  const artworkSourceDir = path.join(repoRoot, 'public', 'artwork');
  let artworkCopied = false;
  try {
    await fs.access(artworkSourceDir);
    await fs.cp(artworkSourceDir, path.join(outDir, 'artwork'), { recursive: true });
    artworkCopied = true;
  } catch (err: unknown) {
    artworkCopied = err === null;
  }

  const shakaCandidates = [
    path.join(repoRoot, 'node_modules', 'shaka-player', 'dist', 'shaka-player.compiled.js'),
    path.join(
      repoRoot, 'node_modules', '@openwebclient', 'media-shaka', 'node_modules',
      'shaka-player', 'dist', 'shaka-player.compiled.js',
    ),
  ];
  let shakaCopied = false;
  for (const candidate of shakaCandidates) {
    try {
      await fs.access(candidate);
      await fs.mkdir(path.join(outDir, 'vendor', 'shaka-player'), { recursive: true });
      await fs.copyFile(candidate, path.join(outDir, 'vendor', 'shaka-player', 'shaka-player.compiled.js'));
      shakaCopied = true;
      break;
    } catch (err: unknown) {
      if (shakaCopied) break;
      void err;
    }
  }

  const releaseMetadata = {
    ...targetConfig,
    artworkCopied,
    componentRegistry: buildComponentRegistryProvenance(
      defaults.registryUrl !== undefined ? { registryUrl: defaults.registryUrl } : {},
    ),
  };
  await fs.writeFile(path.join(outDir, 'release-target.json'), JSON.stringify(releaseMetadata, null, 2), 'utf8');

  const { manifest } = await stampVersionManifest(outDir, {
    commitSha: defaults.commitSha,
    ref: defaults.ref,
    appName: `bmsse-${targetId}`,
  });
  await emitPwaReleaseAssets({
    outDir,
    targetConfig,
    cacheVersion: manifest.releaseId,
    precacheUrls: [
      './',
      './index.html',
      './manifest.webmanifest',
      './icons/icon-192.png',
      './icons/icon-512.png',
      './openclient-config.js',
      './release-target.json',
      `./${hashedEntryName}`,
      './version.json',
    ],
  });

  const packagingFiles: string[] = [];
  if (targetConfig.packaging?.format === 'wgt') {
    await fs.writeFile(path.join(outDir, 'config.xml'), renderTizenConfigXml(targetConfig, manifest.releaseId), 'utf8');
    await fs.writeFile(path.join(outDir, 'icon.png'), buildTvLauncherIconPng(117));
    packagingFiles.push('config.xml', 'icon.png');
  } else if (targetConfig.packaging?.format === 'ipk') {
    await fs.writeFile(path.join(outDir, 'appinfo.json'), renderWebosAppInfo(targetConfig, manifest.releaseId), 'utf8');
    await fs.writeFile(path.join(outDir, 'icon.png'), buildTvLauncherIconPng(80));
    await fs.writeFile(path.join(outDir, 'largeIcon.png'), buildTvLauncherIconPng(130));
    packagingFiles.push('appinfo.json', 'icon.png', 'largeIcon.png');
  }

  return { targetId, outDir, manifest, packagingFiles };
};

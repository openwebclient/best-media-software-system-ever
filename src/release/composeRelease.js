import fs from 'node:fs/promises';
import path from 'node:path';

import { stampVersionManifest } from '@build-once-spa/deploy-cli';
import { createViteRuntimeBootstrapScript } from '@build-once-spa/vite';

async function copyDir(src, dest) {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

function renderTizenConfigXml(targetConfig, releaseId) {
  const pkgId = targetConfig.packaging?.packageId || 'org.openclient.media.tizen';
  const tizenVer = targetConfig.packaging?.tizenVersion || '4.0';
  return `<?xml version="1.0" encoding="UTF-8"?>
<widget xmlns="http://www.w3.org/ns/widgets" xmlns:tizen="http://tizen.org/ns/widgets" id="${pkgId}" version="0.1.0">
  <name>${targetConfig.displayName}</name>
  <content src="index.html"/>
  <tizen:application id="${pkgId}.app" package="${pkgId}" required_version="${tizenVer}"/>
  <tizen:profile name="tv-samsung"/>
  <description>Composed build-once release (${releaseId})</description>
</widget>
`;
}

function renderWebosAppInfo(targetConfig, releaseId) {
  return JSON.stringify(
    {
      id: targetConfig.packaging?.appId || 'org.openclient.media.webos',
      version: '0.1.0',
      vendor: targetConfig.packaging?.vendor || 'OpenClient Contributors',
      type: 'web',
      main: 'index.html',
      title: targetConfig.displayName,
      releaseId,
    },
    null,
    2,
  );
}

/**
 * Stitches `shared-browser-client-components` + target profile + build-once-spa-platform
 * runtime bootstrap & manifest stamping into a viable, deployable release directory.
 */
export async function composeTargetRelease({
  repoRoot,
  targetId,
  outDir,
  commitSha = process.env.GITHUB_SHA || '1111aaaa2222bbbb',
  ref = process.env.GITHUB_REF_NAME || 'main',
} = {}) {
  const targetFile = path.join(repoRoot, 'targets', `${targetId}.json`);
  const targetConfig = JSON.parse(await fs.readFile(targetFile, 'utf8'));

  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(outDir, { recursive: true });

  // Inject @build-once-spa/vite synchronous head bootstrapper (never re-implemented)
  const rawHtml = await fs.readFile(path.join(repoRoot, 'public', 'index.html'), 'utf8');
  const bootstrapTag = `<script>${createViteRuntimeBootstrapScript()}</script>`;
  const html = rawHtml
    .replace('<!-- __BUILD_ONCE_BOOTSTRAP__ -->', bootstrapTag)
    .replace('<title>OpenClient Media — Composed Release</title>', `<title>${targetConfig.displayName}</title>`);
  await fs.writeFile(path.join(outDir, 'index.html'), html, 'utf8');

  // Copy composed app + shared-browser-client-components + @build-once-spa/runtime-base-path
  await fs.copyFile(path.join(repoRoot, 'src', 'browserEntry.js'), path.join(outDir, 'browserEntry.js'));
  await copyDir(path.join(repoRoot, 'src'), path.join(outDir, 'src'));

  const sbcSrc = path.join(repoRoot, 'node_modules', 'shared-browser-client-components', 'src');
  await copyDir(sbcSrc, path.join(outDir, 'vendor', 'shared-browser-client-components'));

  const runtimeDist = path.join(
    repoRoot,
    'node_modules',
    '@build-once-spa',
    'runtime-base-path',
    'dist',
  );
  await copyDir(runtimeDist, path.join(outDir, 'vendor', 'runtime-base-path'));

  // Bundle Google Shaka Player locally into the release (zero external CDN dependency)
  const shakaCandidates = [
    path.join(repoRoot, 'node_modules', 'shaka-player', 'dist', 'shaka-player.compiled.js'),
    path.join(
      repoRoot,
      'node_modules',
      'shared-browser-client-components',
      'node_modules',
      'shaka-player',
      'dist',
      'shaka-player.compiled.js',
    ),
  ];
  for (const candidate of shakaCandidates) {
    try {
      await fs.access(candidate);
      await fs.mkdir(path.join(outDir, 'vendor', 'shaka-player'), { recursive: true });
      await fs.copyFile(
        candidate,
        path.join(outDir, 'vendor', 'shaka-player', 'shaka-player.compiled.js'),
      );
      break;
    } catch {
      // Try next node_modules resolution path
    }
  }

  // Write declarative target manifest consumed at runtime
  await fs.writeFile(
    path.join(outDir, 'release-target.json'),
    JSON.stringify(targetConfig, null, 2),
    'utf8',
  );

  // Stamp version.json provenance strictly via @build-once-spa/deploy-cli
  const { manifest } = await stampVersionManifest(outDir, {
    commitSha,
    ref,
    appName: `bmsse-${targetId}`,
  });

  // Emit OEM packaging descriptors for packaged Smart TV targets
  const packagingFiles = [];
  if (targetConfig.packaging?.format === 'wgt') {
    await fs.writeFile(
      path.join(outDir, 'config.xml'),
      renderTizenConfigXml(targetConfig, manifest.releaseId),
      'utf8',
    );
    packagingFiles.push('config.xml');
  } else if (targetConfig.packaging?.format === 'ipk') {
    await fs.writeFile(
      path.join(outDir, 'appinfo.json'),
      renderWebosAppInfo(targetConfig, manifest.releaseId),
      'utf8',
    );
    packagingFiles.push('appinfo.json');
  }

  return {
    targetId,
    outDir,
    manifest,
    packagingFiles,
  };
}

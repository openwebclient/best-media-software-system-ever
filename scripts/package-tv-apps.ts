#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { renderOpenClientConfigScript } from '#bootstrap/runtimeConfig';
import { composeTargetRelease } from '#release/composeRelease';
import { packageTvTargetDirectory } from '#release/tvBundlePackager';
import { resolveScriptEnvDefaults } from './config/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const readFlag = (args: readonly string[], name: string): string | undefined => {
  const idx = args.indexOf(name);
  return idx !== -1 ? args[idx + 1] : undefined;
};

/** Parses CLI flags and composition-root defaults for Smart TV `.wgt` / `.ipk` packaging. */
export const parseTvPackageArgs = (
  args: readonly string[],
  repoRoot = REPO_ROOT,
  envDefaults = resolveScriptEnvDefaults(),
): { readonly serverUrl: string | undefined; readonly outRoot: string } => {
  const serverUrl = readFlag(args, '--server') || envDefaults.jellyfinServerUrl || undefined;
  const outRoot = path.resolve(repoRoot, readFlag(args, '--out') || path.join('dist', 'tv-packages'));
  return { serverUrl, outRoot };
};

/** Packages Tizen `.wgt` and webOS `.ipk.zip` sideloadable Smart TV bundles. */
export const runPackageTvApps = async (args: readonly string[], repoRoot = REPO_ROOT) => {
  const { serverUrl, outRoot } = parseTvPackageArgs(args, repoRoot);
  const specs: ReadonlyArray<{ targetId: string; filename: string }> = [
    { targetId: 'tizen', filename: 'openclient-media-tizen.wgt' },
    { targetId: 'webos', filename: 'openclient-media-webos.ipk.zip' },
  ];

  const artifacts: Array<{ targetId: string; archive: string; fileCount: number; bytes: number }> = [];
  for (const spec of specs) {
    const stageDir = path.join(outRoot, 'staging', spec.targetId);
    await composeTargetRelease({ repoRoot, targetId: spec.targetId, outDir: stageDir });

    const runtimeConfig = renderOpenClientConfigScript({
      uiMode: 'tv',
      ...(serverUrl ? { backendMode: 'jellyfin-live', serverUrl } : {}),
    });
    await fs.writeFile(path.join(stageDir, 'openclient-config.js'), runtimeConfig, 'utf8');

    const packed = await packageTvTargetDirectory(stageDir, path.join(outRoot, spec.filename));
    artifacts.push({
      targetId: spec.targetId,
      archive: path.relative(repoRoot, packed.archivePath),
      fileCount: packed.fileCount,
      bytes: packed.bytes,
    });
  }

  return { ok: true, serverUrl: serverUrl ?? 'in-memory-demo', artifacts };
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runPackageTvApps(process.argv.slice(2))
    .then((report) => { console.log(JSON.stringify(report, null, 2)); })
    .catch((err: unknown) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    });
}

#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { composeTargetRelease } from '#release/composeRelease';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

/** Resolves the `--target` CLI argument (defaulting to `'desktop-web'`). */
export const parseRequestedTarget = (args: readonly string[]): string => {
  const targetIdx = args.indexOf('--target');
  const nextVal = targetIdx !== -1 ? args[targetIdx + 1] : undefined;
  return nextVal || 'desktop-web';
};

/** Composes one or all release targets under `repoRoot` and returns summary metadata. */
export const runComposeReleaseCli = async (args: readonly string[], repoRoot = REPO_ROOT) => {
  const requested = parseRequestedTarget(args);
  const targetFiles = (await fs.readdir(path.join(repoRoot, 'targets')))
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace(/\.json$/, ''))
    .sort();

  const targets = requested === 'all' ? targetFiles : [requested];
  const results: Array<{
    targetId: string;
    outDir: string;
    releaseId: string;
    packagingFiles: string[];
  }> = [];

  for (const targetId of targets) {
    const outDir =
      requested === 'all'
        ? path.join(repoRoot, 'dist', 'targets', targetId)
        : path.join(repoRoot, 'dist');
    const res = await composeTargetRelease({ repoRoot, targetId, outDir });
    results.push({
      targetId: res.targetId,
      outDir: path.relative(repoRoot, res.outDir),
      releaseId: res.manifest.releaseId,
      packagingFiles: res.packagingFiles,
    });
  }

  return results;
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runComposeReleaseCli(process.argv.slice(2))
    .then((composed) => { console.log(JSON.stringify({ ok: true, composed }, null, 2)); })
    .catch((err: unknown) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    });
}

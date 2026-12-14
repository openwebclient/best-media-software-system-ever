#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { composeTargetRelease } from '../src/release/composeRelease.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const targetIdx = args.indexOf('--target');
  const requested =
    targetIdx !== -1 && args[targetIdx + 1] ? args[targetIdx + 1]! : 'desktop-web';

  const targetFiles = (await fs.readdir(path.join(REPO_ROOT, 'targets')))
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
        ? path.join(REPO_ROOT, 'dist', 'targets', targetId)
        : path.join(REPO_ROOT, 'dist');
    const res = await composeTargetRelease({ repoRoot: REPO_ROOT, targetId, outDir });
    results.push({
      targetId: res.targetId,
      outDir: path.relative(REPO_ROOT, res.outDir),
      releaseId: res.manifest.releaseId,
      packagingFiles: res.packagingFiles,
    });
  }

  console.log(JSON.stringify({ ok: true, composed: results }, null, 2));
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});

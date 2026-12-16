#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderOpenClientConfigScript } from '../src/bootstrap/runtimeConfig.ts';
import { composeTargetRelease } from '../src/release/composeRelease.ts';
import { packageTvTargetDirectory } from '../src/release/tvBundlePackager.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function readFlag(args: readonly string[], name: string): string | undefined {
  const idx = args.indexOf(name);

  return idx !== -1 ? args[idx + 1] : undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const serverUrl = readFlag(args, '--server') || process.env['JELLYFIN_SERVER_URL'] || undefined;
  const outRoot = path.resolve(REPO_ROOT, readFlag(args, '--out') || path.join('dist', 'tv-packages'));
  const specs: ReadonlyArray<{ targetId: string; filename: string }> = [
    { targetId: 'tizen', filename: 'openclient-media-tizen.wgt' },
    { targetId: 'webos', filename: 'openclient-media-webos.ipk.zip' },
  ];

  const artifacts: Array<{ targetId: string; archive: string; fileCount: number; bytes: number }> = [];
  for (const spec of specs) {
    const stageDir = path.join(outRoot, 'staging', spec.targetId);
    await composeTargetRelease({ repoRoot: REPO_ROOT, targetId: spec.targetId, outDir: stageDir });

    const runtimeConfig = renderOpenClientConfigScript({
      uiMode: 'tv',
      ...(serverUrl ? { backendMode: 'jellyfin-live', serverUrl } : {}),
    });
    await fs.writeFile(path.join(stageDir, 'openclient-config.js'), runtimeConfig, 'utf8');

    const packed = await packageTvTargetDirectory(stageDir, path.join(outRoot, spec.filename));
    artifacts.push({
      targetId: spec.targetId,
      archive: path.relative(REPO_ROOT, packed.archivePath),
      fileCount: packed.fileCount,
      bytes: packed.bytes,
    });
  }

  console.log(JSON.stringify({ ok: true, serverUrl: serverUrl ?? 'in-memory-demo', artifacts }, null, 2));
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});

#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderOpenClientConfigScript } from '../src/bootstrap/runtimeConfig.ts';
import { composeTargetRelease } from '../src/release/composeRelease.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function readFlag(args: readonly string[], name: string): string | undefined {
  const idx = args.indexOf(name);

  return idx !== -1 ? args[idx + 1] : undefined;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const targetId = readFlag(args, '--target') || 'desktop-web';
  const outDir = path.resolve(REPO_ROOT, readFlag(args, '--out') || 'dist');
  const sameOrigin = args.includes('--same-origin');
  const serverUrl = sameOrigin
    ? 'same-origin'
    : (readFlag(args, '--server') || process.env['JELLYFIN_SERVER_URL'] || '/jellyfin');

  const release = await composeTargetRelease({ repoRoot: REPO_ROOT, targetId, outDir });
  const configJs = renderOpenClientConfigScript({
    backendMode: 'jellyfin-live',
    serverUrl,
  });

  await fs.writeFile(path.join(outDir, 'openclient-config.js'), configJs, 'utf8');

  console.log(
    JSON.stringify(
      {
        ok: true,
        targetId: release.targetId,
        outDir: path.relative(REPO_ROOT, outDir),
        serverUrl,
        dropInHint: sameOrigin
          ? 'Mount outDir directly into Jellyfin via --webdir or JELLYFIN_WEB_DIR.'
          : 'Serve outDir via Nginx/Docker or any static host.',
      },
      null,
      2,
    ),
  );
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});

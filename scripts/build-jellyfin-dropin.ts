#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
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

async function archiveDropinBundle(
  outDir: string,
  zipOutPath: string,
): Promise<{ zipPath: string; checksumPath: string; sha256: string }> {
  const absZip = path.resolve(REPO_ROOT, zipOutPath);
  const checksumPath = `${absZip}.sha256`;

  await fs.mkdir(path.dirname(absZip), { recursive: true });
  await fs.rm(absZip, { force: true });

  execFileSync('zip', ['-rq', absZip, '.'], { cwd: outDir, stdio: 'pipe' });

  const zipBytes = await fs.readFile(absZip);
  const sha256 = crypto.createHash('sha256').update(zipBytes).digest('hex');
  const line = `${sha256}  ${path.basename(absZip)}\n`;

  await fs.writeFile(checksumPath, line, 'utf8');

  return {
    zipPath: path.relative(REPO_ROOT, absZip),
    checksumPath: path.relative(REPO_ROOT, checksumPath),
    sha256,
  };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const targetId = readFlag(args, '--target') || 'desktop-web';
  const outDir = path.resolve(REPO_ROOT, readFlag(args, '--out') || 'dist');

  const sameOrigin = args.includes('--same-origin');
  const rawUi = (readFlag(args, '--ui') || 'web').trim().toLowerCase();
  const uiMode: 'web' | 'tv' = rawUi === 'tv' ? 'tv' : 'web';
  const zipArg = readFlag(args, '--zip');

  const serverUrl = sameOrigin
    ? 'same-origin'
    : (readFlag(args, '--server') || process.env['JELLYFIN_SERVER_URL'] || '/jellyfin');

  const release = await composeTargetRelease({ repoRoot: REPO_ROOT, targetId, outDir });
  const configJs = renderOpenClientConfigScript({
    backendMode: 'jellyfin-live',
    serverUrl,
    uiMode,
  });

  await fs.writeFile(path.join(outDir, 'openclient-config.js'), configJs, 'utf8');

  const archive = zipArg ? await archiveDropinBundle(outDir, zipArg) : null;

  console.log(
    JSON.stringify(
      {
        ok: true,
        targetId: release.targetId,
        outDir: path.relative(REPO_ROOT, outDir),
        serverUrl,
        uiMode,
        ...(archive ?? {}),
        dropInHint: sameOrigin
          ? 'Extract zip or mount outDir directly into Jellyfin via --webdir or JELLYFIN_WEB_DIR.'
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

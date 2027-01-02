#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { renderOpenClientConfigScript } from '#bootstrap/runtimeConfig';
import { composeTargetRelease } from '#release/composeRelease';
import { INFRA_DEFAULTS } from '../infra/config/index.ts';
import { resolveScriptEnvDefaults } from './config/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const readFlag = (args: readonly string[], name: string): string | undefined => {
  const idx = args.indexOf(name);
  return idx !== -1 ? args[idx + 1] : undefined;
};

/** Parsed options for building a Jellyfin `--webdir` / Docker drop-in bundle. */
export interface DropinCliOptions {
  readonly targetId: string;
  readonly outDir: string;
  readonly uiMode: 'web' | 'tv';
  readonly zipArg: string | undefined;
  readonly sameOrigin: boolean;
  readonly serverUrl: string;
}

/** Parses CLI flags and composition-root defaults for `build-jellyfin-dropin`. */
export const parseDropinArgs = (
  args: readonly string[],
  repoRoot = REPO_ROOT,
  envDefaults = resolveScriptEnvDefaults(),
): DropinCliOptions => {
  const targetId = readFlag(args, '--target') || 'desktop-web';
  const outDir = path.resolve(repoRoot, readFlag(args, '--out') || 'dist');

  const sameOrigin = args.includes('--same-origin');
  const rawUi = (readFlag(args, '--ui') || 'web').trim().toLowerCase();
  const uiMode: 'web' | 'tv' = rawUi === 'tv' ? 'tv' : 'web';

  const zipArg = readFlag(args, '--zip');
  const serverUrl = sameOrigin
    ? 'same-origin'
    : (readFlag(args, '--server') || envDefaults.jellyfinServerUrl || INFRA_DEFAULTS.JELLYFIN_BASE_PATH);
  return { targetId, outDir, uiMode, zipArg, sameOrigin, serverUrl };
};

const archiveDropinBundle = async (
  outDir: string,
  zipOutPath: string,
  repoRoot = REPO_ROOT,
): Promise<{ zipPath: string; checksumPath: string; sha256: string }> => {
  const absZip = path.resolve(repoRoot, zipOutPath);
  const checksumPath = `${absZip}.sha256`;

  await fs.mkdir(path.dirname(absZip), { recursive: true });
  await fs.rm(absZip, { force: true });

  execFileSync('zip', ['-rq', absZip, '.'], { cwd: outDir, stdio: 'pipe' });

  const zipBytes = await fs.readFile(absZip);
  const sha256 = crypto.createHash('sha256').update(zipBytes).digest('hex');
  await fs.writeFile(checksumPath, `${sha256}  ${path.basename(absZip)}\n`, 'utf8');

  return {
    zipPath: path.relative(repoRoot, absZip),
    checksumPath: path.relative(repoRoot, checksumPath),
    sha256,
  };
};

/** Composes and writes a Jellyfin drop-in distribution bundle and optional checksummed archive. */
export const buildJellyfinDropin = async (args: readonly string[], repoRoot = REPO_ROOT) => {
  const opts = parseDropinArgs(args, repoRoot);
  const release = await composeTargetRelease({ repoRoot, targetId: opts.targetId, outDir: opts.outDir });
  const configJs = renderOpenClientConfigScript({
    backendMode: 'jellyfin-live',
    serverUrl: opts.serverUrl,
    uiMode: opts.uiMode,
  });

  await fs.writeFile(path.join(opts.outDir, 'openclient-config.js'), configJs, 'utf8');
  const archive = opts.zipArg ? await archiveDropinBundle(opts.outDir, opts.zipArg, repoRoot) : null;

  return {
    ok: true,
    targetId: release.targetId,
    outDir: path.relative(repoRoot, opts.outDir),
    serverUrl: opts.serverUrl,
    uiMode: opts.uiMode,
    ...(archive ?? {}),
    dropInHint: opts.sameOrigin
      ? 'Extract zip or mount outDir directly into Jellyfin via --webdir or JELLYFIN_WEB_DIR.'
      : 'Serve outDir via Nginx/Docker or any static host.',
  };
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  buildJellyfinDropin(process.argv.slice(2))
    .then((report) => { console.log(JSON.stringify(report, null, 2)); })
    .catch((err: unknown) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    });
}

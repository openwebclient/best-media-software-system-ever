import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createSsrHttpServer } from '#ssr';
import type { TargetConfig } from '#types';
import { isRecord, safeJsonParse } from '#utils';
import { resolveSsrScriptDefaults } from './config/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

/** Parses a target JSON manifest without unsafe type assertions. */
export const parseSsrTargetConfig = (rawText: string, filePath: string): TargetConfig => {
  const raw = safeJsonParse(rawText);
  if (!isRecord(raw) || typeof raw['targetId'] !== 'string' || !raw['targetId']) {
    throw new TypeError(`Invalid target manifest at ${filePath}`);
  }
  return {
    targetId: raw['targetId'],
    displayName: typeof raw['displayName'] === 'string' ? raw['displayName'] : raw['targetId'],
    ...(typeof raw['authMode'] === 'string' ? { authMode: raw['authMode'] } : {}),
    ...(isRecord(raw['featureFlags']) ? { featureFlags: raw['featureFlags'] } : {}),
  };
};

/** Starts the reference SSR HTTP server using resolved composition-root defaults. */
export const startSsrServer = async (repoRoot = REPO_ROOT) => {
  const cfg = resolveSsrScriptDefaults(repoRoot);
  const targetPath = path.join(repoRoot, 'targets', `${cfg.targetId}.json`);
  const targetConfig = parseSsrTargetConfig(await fs.readFile(targetPath, 'utf8'), targetPath);
  const server = createSsrHttpServer({ distDir: cfg.distDir, basePath: cfg.basePath, targetConfig });
  const bound = await server.listen(cfg.port, '127.0.0.1');
  return { server, bound, targetId: cfg.targetId, distDir: cfg.distDir };
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  startSsrServer()
    .then(({ bound, targetId, distDir }) => {
      console.log(`[openclient-ssr] Listening on ${bound.url} (target=${targetId}, dist=${distDir})`);
    })
    .catch((err: unknown) => {
      console.error(err);
      process.exitCode = 1;
    });
}

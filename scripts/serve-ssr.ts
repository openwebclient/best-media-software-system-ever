import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSsrHttpServer } from '../src/ssr/index.ts';
import type { TargetConfig } from '../src/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env['PORT'] || 4180);
const DIST_DIR = path.resolve(REPO_ROOT, process.env['SSR_DIST_DIR'] || 'dist');
const TARGET_ID = process.env['SSR_TARGET'] || 'desktop-web';

async function main(): Promise<void> {
  const targetPath = path.join(REPO_ROOT, 'targets', `${TARGET_ID}.json`);
  const targetConfig = JSON.parse(await fs.readFile(targetPath, 'utf8')) as TargetConfig;
  const server = createSsrHttpServer({
    distDir: DIST_DIR,
    basePath: process.env['SSR_BASE_PATH'] || '/',
    targetConfig,
  });
  const bound = await server.listen(PORT, '127.0.0.1');
  console.log(`[openclient-ssr] Listening on ${bound.url} (target=${TARGET_ID}, dist=${DIST_DIR})`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});

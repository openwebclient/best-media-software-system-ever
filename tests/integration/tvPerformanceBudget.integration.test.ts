import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { createTargetConfigFixture } from "#test-fixtures";
import { createMediaApp } from "#app/createMediaApp";
import { bindViewEvents } from "#app/controllers/bindViewEvents";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");
const execFileAsync = promisify(execFile);

async function collectExternalSpecifiers(): Promise<string[]> {
  const pkgRaw = await fs.readFile(path.join(REPO_ROOT, 'package.json'), 'utf8');
  const parsed: unknown = JSON.parse(pkgRaw);
  const depsObj = typeof parsed === 'object' && parsed !== null ? Reflect.get(parsed, 'dependencies') : null;
  const depNames = typeof depsObj === 'object' && depsObj !== null ? Object.keys(depsObj) : [];
  const externals = new Set<string>(depNames);

  async function scanDir(dir: string): Promise<void> {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { await scanDir(full); continue; }
      if (!entry.name.endsWith('.js')) continue;
      const src = await fs.readFile(full, 'utf8');
      for (const m of src.matchAll(/(?:from|import)\s*\(?\s*['"`]([^./#][^'"`]+)['"`]/g)) {
        const spec = m[1];
        if (spec && depNames.some((dep) => spec === dep || spec.startsWith(`${dep}/`))) externals.add(spec);
      }
    }
  }
  await scanDir(path.join(REPO_ROOT, 'dist-lib', 'src'));
  return [...externals].sort();
}

const LAZY_FEATURE_RUNTIME_MARKERS = [
  'registerTizenHardwareKeys',
  'createTvExitConfirmationGuard',
  'createZeroTrustSessionController',
  'ZERO_TRUST_CONSTANTS',
] as const;

async function measureBundledTvShellGzipKb(): Promise<{ rawKb: number; gzipKb: number }> {
  const rolldownBin = path.join(REPO_ROOT, 'node_modules', '.bin', 'rolldown');
  const entry = path.join(REPO_ROOT, 'dist-lib', 'src', 'main.js');
  const externalFlags = (await collectExternalSpecifiers()).flatMap((spec) => ['--external', spec]);
  const tmpOutDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tv-shell-rolldown-'));

  try {
    await execFileAsync(rolldownBin, [
      entry,
      '-f', 'esm',
      '-p', 'browser',
      '-m',
      '--dir', tmpOutDir,
      ...externalFlags,
    ], { encoding: 'buffer', maxBuffer: 4 * 1024 * 1024 });

    const mainChunk = await fs.readFile(path.join(tmpOutDir, 'main.js'));
    const mainSource = mainChunk.toString('utf8');
    for (const marker of LAZY_FEATURE_RUNTIME_MARKERS) {
      assert.equal(
        mainSource.includes(marker),
        false,
        `TV shell entry main.js must not statically bundle lazy feature symbol "${marker}"`,
      );
    }

    const gzip = zlib.gzipSync(mainChunk, { level: 9 }).length;
    return { rawKb: Number((mainChunk.length / 1024).toFixed(2)), gzipKb: Number((gzip / 1024).toFixed(2)) };
  } finally {
    await fs.rm(tmpOutDir, { recursive: true, force: true });
  }
}

async function assertNoStaticLazyFeatureImports(): Promise<void> {
  const eagerFiles: string[] = [path.join(REPO_ROOT, 'src', 'main.ts')];
  async function walkTs(cur: string): Promise<void> {
    const entries = (await fs.readdir(cur, { withFileTypes: true }))
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (e.name === '__tests__' || e.name === '__fixtures__') continue;
      const full = path.join(cur, e.name);
      if (e.isDirectory()) await walkTs(full);
      else if (e.name.endsWith('.ts')) eagerFiles.push(full);
    }
  }
  await walkTs(path.join(REPO_ROOT, 'src', 'app'));

  const staticImportRe = /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^'"\n]*?\bfrom\s*)?['"]([^'"]+)['"]/g;
  const lazyFeatureRe = /(?:features\/(?:security|device)|#(?:security|device)(?:\/|$))/;
  const lazyRouteRe = /(?:^|\/)routes\//;
  const browserEntryFiles = new Set(['src/main.ts', 'src/app/index.ts', 'src/app/browserEntry.ts']);

  for (const file of eagerFiles) {
    const rel = path.relative(REPO_ROOT, file).split(path.sep).join('/');
    const src = await fs.readFile(file, 'utf8');
    for (const match of src.matchAll(staticImportRe)) {
      const specifier = match[1] ?? '';
      assert.equal(
        lazyFeatureRe.test(specifier),
        false,
        `Eager boot file ${rel} must not statically import lazy feature "${specifier}"`,
      );
      // Browser entry must never pull in the synchronous test/SSR route map (src/app/routes.ts).
      if (browserEntryFiles.has(rel)) {
        assert.equal(
          /(?:^|\/)routes(?:\.ts)?$/.test(specifier),
          false,
          `Browser entry file ${rel} must not import synchronous route map "${specifier}"`,
        );
      }
      // Only src/app/routes.ts (non-browser test/SSR harness) and renderActiveView.ts's error fallback may statically import routes.
      const isAllowedRouteStatic =
        rel === 'src/app/routes.ts' ||
        (rel === 'src/app/shell/renderActiveView.ts' && specifier.endsWith('routes/error/index.ts'));
      if (!isAllowedRouteStatic) {
        assert.equal(
          lazyRouteRe.test(specifier),
          false,
          `Eager boot file ${rel} must not statically import lazy route "${specifier}" (use dynamic import() in composerRoutes.ts)`,
        );
      }
    }
  }
}

async function collectJsBuffers(
  dir: string,
  excludeSubpaths: ReadonlySet<string> = new Set(),
): Promise<Buffer[]> {
  const chunks: Buffer[] = [];
  async function walk(cur: string): Promise<void> {
    const entries = (await fs.readdir(cur, { withFileTypes: true }))
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (e.name === '__tests__' || e.name === '__fixtures__') continue;
      const full = path.join(cur, e.name);
      const rel = path.relative(dir, full).split(path.sep).join('/');
      if (excludeSubpaths.has(rel)) continue;
      if (e.isDirectory()) await walk(full);
      else if (e.name.endsWith('.js')) chunks.push(await fs.readFile(full));
    }
  }
  await walk(dir);
  return chunks;
}

function summarizeBuffersGzipKb(chunks: readonly Buffer[]): { rawKb: number; gzipKb: number } {
  const raw = chunks.reduce((sum, buf) => sum + buf.length, 0);
  const gzip = chunks.length > 0 ? zlib.gzipSync(Buffer.concat(chunks), { level: 9 }).length : 0;
  return { rawKb: Number((raw / 1024).toFixed(2)), gzipKb: Number((gzip / 1024).toFixed(2)) };
}

async function measureComposerGzipKb(
  dir: string,
  excludeSubpaths: ReadonlySet<string> = new Set(),
): Promise<{ rawKb: number; gzipKb: number }> {
  return summarizeBuffersGzipKb(await collectJsBuffers(dir, excludeSubpaths));
}

describe('Composer Smart TV Performance Budget & 50-Cycle Zero-Leak Gate', () => {
  it('enforces 7-target TV shell <= 38KB, dist-lib <= 45KB gzip budgets, and 0 leaks', async () => {
    const budgetMode = process.env['TV_BUDGET_MODE'] ?? 'enforce';
    const reportOrEnforce = (actualKb: number, ceilingKb: number, msg: string): void => {
      assert.ok(actualKb > 0, `Expected non-empty bundle measurement: ${msg}`);
      const deltaKb = Number((actualKb - ceilingKb).toFixed(2));
      if (actualKb <= ceilingKb) return;
      if (budgetMode === 'enforce') assert.fail(`${msg} (delta=+${deltaKb}KB)`);
      console.warn(`[WARN TV_BUDGET_MODE=${budgetMode}] ${msg} (delta=+${deltaKb}KB; tracked in openwebclient/openwebclient#205)`);
    };

    await assertNoStaticLazyFeatureImports();

    const tvShellSize = await measureBundledTvShellGzipKb();
    reportOrEnforce(
      tvShellSize.gzipKb,
      38,
      `Composer client TV shell gzip ${tvShellSize.gzipKb}KB exceeded 38KB Smart TV budget`,
    );

    const clientLibSize = await measureComposerGzipKb(
      path.join(REPO_ROOT, 'dist-lib'),
      new Set(['server', 'src/features/device', 'src/features/security', 'src/routes']),
    );
    reportOrEnforce(
      clientLibSize.gzipKb,
      45,
      `Base eager browser client dist-lib (excluding server, lazy features, and lazy src/routes) gzip ${clientLibSize.gzipKb}KB exceeded 45KB ceiling`,
    );

    const lazyRouteChunks = await collectJsBuffers(path.join(REPO_ROOT, 'dist-lib', 'src', 'routes'));
    const lazyRoutesSize = summarizeBuffersGzipKb(lazyRouteChunks);
    reportOrEnforce(
      lazyRoutesSize.gzipKb,
      8.5,
      `Lazy src/routes chunks gzip ${lazyRoutesSize.gzipKb}KB exceeded 8.5KB cap`,
    );

    const lazyFeatureChunks = [
      ...(await collectJsBuffers(path.join(REPO_ROOT, 'dist-lib', 'src', 'features', 'device'))),
      ...(await collectJsBuffers(path.join(REPO_ROOT, 'dist-lib', 'src', 'features', 'security'))),
    ];
    const lazyFeaturesSize = summarizeBuffersGzipKb(lazyFeatureChunks);
    reportOrEnforce(
      lazyFeaturesSize.gzipKb,
      5,
      `Lazy features/security + features/device gzip ${lazyFeaturesSize.gzipKb}KB exceeded 5KB cap`,
    );

    const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
    const mockRoot: EventTarget = {
      addEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
        if (!fn) return;
        let set = listeners.get(type);
        if (!set) {
          set = new Set();
          listeners.set(type, set);
        }
        set.add(fn);
      },
      removeEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
        if (!fn) return;
        listeners.get(type)?.delete(fn);
      },
      dispatchEvent(): boolean {
        return true;
      },
    };

    const routes = ['/', '/browse', '/libraries', '/calendar', '/lists', '/music', '/comics', '/admin', '/settings'];
    const heapBefore = process.memoryUsage().heapUsed;

    for (let i = 0; i < 50; i += 1) {
      const app = createMediaApp({
        targetConfig: createTargetConfigFixture(),
        backend: createInMemoryBackendAdapter({ flavor: i % 2 === 0 ? 'jellyfin' : 'ott' }),
        runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
      });
      const handle = await app.boot();
      const unbind = bindViewEvents(app, mockRoot, () => {});
      app.router.navigate(routes[i % routes.length] ?? '/');
      unbind();
      handle.stop();
      assert.equal(app.pluginRegistry.list().length, 0, 'All 7 EventBus plugins must tear down on stop()');
    }

    let remainingListeners = 0;
    for (const set of listeners.values()) remainingListeners += set.size;
    assert.equal(remainingListeners, 0, `Expected 0 leaked DOM listeners after 50 cycles, found ${remainingListeners}`);

    const heapDeltaMb = (process.memoryUsage().heapUsed - heapBefore) / (1024 * 1024);
    assert.ok(heapDeltaMb < 40, `Unexpected heap growth after 50 boot+route cycles: ${heapDeltaMb.toFixed(2)} MB`);
  });
});

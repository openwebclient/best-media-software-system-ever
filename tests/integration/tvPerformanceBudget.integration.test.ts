import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import zlib from 'node:zlib';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-contract';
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

async function measureBundledTvShellGzipKb(): Promise<{ rawKb: number; gzipKb: number }> {
  const rolldownBin = path.join(REPO_ROOT, 'node_modules', '.bin', 'rolldown');
  const entry = path.join(REPO_ROOT, 'dist-lib', 'src', 'main.js');
  const externalFlags = (await collectExternalSpecifiers()).flatMap((spec) => ['--external', spec]);
  const { stdout } = await execFileAsync(rolldownBin, [
    entry,
    '-f', 'esm',
    '-p', 'browser',
    '-m',
    ...externalFlags,
  ], { encoding: 'buffer', maxBuffer: 4 * 1024 * 1024 });

  const gzip = zlib.gzipSync(stdout, { level: 9 }).length;
  return { rawKb: Number((stdout.length / 1024).toFixed(2)), gzipKb: Number((gzip / 1024).toFixed(2)) };
}

async function measureComposerGzipKb(
  dir: string,
  excludeDirs: ReadonlySet<string> = new Set(),
): Promise<{ rawKb: number; gzipKb: number }> {
  const chunks: Buffer[] = [];
  let raw = 0;
  async function walk(cur: string): Promise<void> {
    const entries = (await fs.readdir(cur, { withFileTypes: true }))
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (e.name === '__tests__' || e.name === '__fixtures__' || excludeDirs.has(e.name)) continue;
      const full = path.join(cur, e.name);
      if (e.isDirectory()) await walk(full);
      else if (e.name.endsWith('.js')) {
        const buf = await fs.readFile(full);
        chunks.push(buf);
        raw += buf.length;
      }
    }
  }
  await walk(dir);
  const gzip = chunks.length > 0 ? zlib.gzipSync(Buffer.concat(chunks), { level: 9 }).length : 0;
  return { rawKb: Number((raw / 1024).toFixed(2)), gzipKb: Number((gzip / 1024).toFixed(2)) };
}

describe('Composer Smart TV Performance Budget & 50-Cycle Zero-Leak Gate', () => {
  it('measures 7-target TV shell & dist-lib gzip sizes (advisory warn under Batch 2 flattening; openwebclient#205) and enforces 0 leaks', async () => {
    const budgetMode = process.env['TV_BUDGET_MODE'] ?? 'advisory';
    const reportOrEnforce = (actualKb: number, ceilingKb: number, msg: string): void => {
      assert.ok(actualKb > 0, `Expected non-empty bundle measurement: ${msg}`);
      const deltaKb = Number((actualKb - ceilingKb).toFixed(2));
      if (actualKb <= ceilingKb) return;
      if (budgetMode === 'enforce') assert.fail(`${msg} (delta=+${deltaKb}KB)`);
      console.warn(`[WARN TV_BUDGET_MODE=${budgetMode}] ${msg} (delta=+${deltaKb}KB; tracked in openwebclient/openwebclient#205)`);
    };

    const tvShellSize = await measureBundledTvShellGzipKb();
    reportOrEnforce(
      tvShellSize.gzipKb,
      38,
      `Composer client TV shell gzip ${tvShellSize.gzipKb}KB exceeded 38KB Smart TV budget`,
    );

    const clientLibSize = await measureComposerGzipKb(
      path.join(REPO_ROOT, 'dist-lib'),
      new Set(['server']),
    );
    reportOrEnforce(
      clientLibSize.gzipKb,
      45,
      `Browser client dist-lib (excluding Node-only ssr/release CLIs) gzip ${clientLibSize.gzipKb}KB exceeded 45KB ceiling`,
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

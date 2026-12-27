import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { minifyDistLib, minifyDistLibCode } from '../minify-dist-lib.ts';

describe('minify-dist-lib', () => {
  it('minifies ESM module source while preserving exported bindings and runtime behavior', async () => {
    const source = [
      'export function addNumbers(firstValue, secondValue) {',
      '  const intermediateTotal = firstValue + secondValue;',
      '  return intermediateTotal;',
      '}',
      'export const ROUTE_LABEL = "Open Media";',
    ].join('\n');

    const minified = minifyDistLibCode(source, 'sample.js');
    assert.ok(minified.length < source.length, 'Expected minified JS to be smaller than raw input');
    assert.ok(minified.includes('addNumbers'), 'Expected exported function name to be preserved');
    assert.ok(minified.includes('ROUTE_LABEL'), 'Expected exported const name to be preserved');

    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-min-code-'));
    try {
      const modPath = path.join(tmpDir, 'sample.mjs');
      await fs.writeFile(modPath, minified, 'utf8');
      const loaded: unknown = await import(pathToFileURL(modPath).href);
      const addFn = typeof loaded === 'object' && loaded !== null ? Reflect.get(loaded, 'addNumbers') : null;
      assert.equal(typeof addFn, 'function');
      if (typeof addFn === 'function') assert.equal(addFn(19, 23), 42);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('throws on invalid JavaScript syntax during minification', () => {
    assert.throws(() => minifyDistLibCode('export function broken( {', 'broken.js'), /minifySync failed/);
  });

  it('recursively minifies .js files inside dist-lib/ and leaves non-JS files untouched', async () => {
    const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-min-dir-'));
    try {
      const nestedDir = path.join(tmpRoot, 'dist-lib', 'views', 'routes');
      await fs.mkdir(nestedDir, { recursive: true });
      const jsFile = path.join(nestedDir, 'demo.js');
      const dtsFile = path.join(nestedDir, 'demo.d.ts');
      const rawJs = 'export function renderDemo(ctx) {\n  const host = ctx.viewHost;\n  return host;\n}\n';
      const rawDts = 'export declare function renderDemo(ctx: unknown): unknown;\n';
      await fs.writeFile(jsFile, rawJs, 'utf8');
      await fs.writeFile(dtsFile, rawDts, 'utf8');

      const stats = await minifyDistLib(tmpRoot);
      assert.equal(stats.filesProcessed, 1);
      assert.ok(stats.bytesSaved > 0);
      assert.equal(await fs.readFile(dtsFile, 'utf8'), rawDts);
    } finally {
      await fs.rm(tmpRoot, { recursive: true, force: true });
    }
  });
});

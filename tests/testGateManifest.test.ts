import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const GATE_SCRIPT = 'test:coverage:gate';
const E2E_SCRIPT = 'test:e2e';

interface PackageManifest {
  scripts?: Record<string, string>;
}

function readScripts(): Record<string, string> {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as PackageManifest;
  assert.ok(pkg.scripts, 'package.json must declare scripts');
  return pkg.scripts;
}

function coverageGatePatterns(script: string): string[] {
  const match = /--tests\s+'([^']+)'/.exec(script);
  assert.ok(match?.[1], `${GATE_SCRIPT} must pass an explicit --tests list`);
  return match[1]
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function e2eFiles(script: string): string[] {
  return [...new Set([...script.matchAll(/tests\/[A-Za-z0-9-]+\.test\.ts/g)].map((match) => match[0]))];
}

function listTests(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const relative = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) listTests(relative, out);
    else if (entry.name.endsWith('.test.ts')) out.push(relative);
  }
  return out.sort();
}

function matchesPattern(file: string, pattern: string): boolean {
  const source = pattern
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('[^/]+');
  return new RegExp(`^${source}$`).test(file);
}

const scripts = readScripts();
const gatePatterns = coverageGatePatterns(scripts[GATE_SCRIPT] ?? '');
const e2e = e2eFiles(scripts[E2E_SCRIPT] ?? '');
const topLevelTests = listTests('tests').filter((file) => path.posix.dirname(file) === 'tests');
const allSourceTests = listTests('src');

describe('merge-gate test manifest (npm test vs coverage gate + e2e)', () => {
  it('should classify every tests/*.test.ts exactly once as gate or e2e', () => {
    const inGate = topLevelTests.filter((file) => gatePatterns.some((pattern) => matchesPattern(file, pattern)));
    const inBoth = inGate.filter((file) => e2e.includes(file));

    assert.deepEqual(inBoth, [], 'test files must not run in both coverage gate and e2e');
    assert.deepEqual(
      [...inGate, ...e2e].sort(),
      topLevelTests,
      `classify every tests/*.test.ts in package.json ${GATE_SCRIPT} (non-E2E) or ${E2E_SCRIPT} (browser/visual E2E)`,
    );
  });

  it('should keep every src/** test file covered by the coverage gate', () => {
    const uncovered = allSourceTests.filter((file) => !gatePatterns.some((pattern) => matchesPattern(file, pattern)));

    assert.deepEqual(uncovered, [], 'all src test files must be included in coverage gate --tests');
  });

  it('should resolve every declared gate and e2e test entry to an existing file', () => {
    const allTests = [...allSourceTests, ...topLevelTests];
    const staleGateEntries = gatePatterns.filter((pattern) => !allTests.some((file) => matchesPattern(file, pattern)));
    const staleE2eEntries = e2e.filter((file) => !topLevelTests.includes(file));

    assert.deepEqual(staleGateEntries, [], 'coverage gate --tests entries must match existing test files');
    assert.deepEqual(staleE2eEntries, [], `${E2E_SCRIPT} entries must match existing tests/*.test.ts files`);
  });
});

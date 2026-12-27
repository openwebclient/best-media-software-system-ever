import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '../..');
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

function e2ePatterns(script: string): string[] {
  return [...new Set([...script.matchAll(/tests\/e2e\/[A-Za-z0-9*.-]+\.test\.ts/g)].map((match) => match[0]))];
}

function listTests(dir: string, out: string[] = []): string[] {
  const fullDir = path.join(ROOT, dir);
  if (!fs.existsSync(fullDir)) return out;
  for (const entry of fs.readdirSync(fullDir, { withFileTypes: true })) {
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
const e2e = e2ePatterns(scripts[E2E_SCRIPT] ?? '');
const integrationTests = listTests('tests/integration');
const e2eTests = listTests('tests/e2e');
const allSourceTests = [...listTests('src'), ...listTests('server'), ...listTests('scripts'), ...listTests('infra')];

describe('merge-gate test manifest (npm test vs coverage gate + e2e)', () => {
  it('should classify every tests/ file under integration or e2e exactly once', () => {
    const topLevelFiles = listTests('tests').filter((f) => path.posix.dirname(f) === 'tests');
    assert.deepEqual(topLevelFiles, [], 'unit tests must not live directly under tests/');

    const inGate = integrationTests.filter((file) => gatePatterns.some((pattern) => matchesPattern(file, pattern)));
    const inE2e = e2eTests.filter((file) => e2e.some((pattern) => matchesPattern(file, pattern)));
    const overlap = [...integrationTests, ...e2eTests].filter(
      (file) => gatePatterns.some((p) => matchesPattern(file, p)) && e2e.some((p) => matchesPattern(file, p)),
    );

    assert.deepEqual(overlap, [], 'test files must not run in both coverage gate and e2e');
    assert.deepEqual(inGate.sort(), integrationTests.sort());
    assert.deepEqual(inE2e.sort(), e2eTests.sort());
  });

  it('should keep every src/**, server/**, scripts/**, and infra/** unit test covered by the coverage gate', () => {
    const uncovered = allSourceTests.filter((file) => !gatePatterns.some((pattern) => matchesPattern(file, pattern)));
    assert.deepEqual(uncovered, [], 'all src, server, scripts, and infra unit test files must be included in coverage gate --tests');
  });

  it('should resolve every declared gate and e2e test entry to an existing file', () => {
    const allTests = [...allSourceTests, ...integrationTests, ...e2eTests];
    const staleGateEntries = gatePatterns.filter((pattern) => !allTests.some((file) => matchesPattern(file, pattern)));
    const staleE2eEntries = e2e.filter((pattern) => !e2eTests.some((file) => matchesPattern(file, pattern)));

    assert.deepEqual(staleGateEntries, [], 'coverage gate --tests entries must match existing test files');
    assert.deepEqual(staleE2eEntries, [], `${E2E_SCRIPT} entries must match existing tests/e2e/*.test.ts files`);
  });
});

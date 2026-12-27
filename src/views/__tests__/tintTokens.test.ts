import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const BARE_WHITE_ALPHA = /rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*[0-9.]+\s*\)/g;

function listSources(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__') listSources(full, out);
    } else if (/\.(ts|css)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(full);
    }
  }

  return out;
}

function findBare(file: string): string[] {
  const hits: string[] = [];

  fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    if (line.trim().startsWith('--')) return;

    for (const match of line.matchAll(BARE_WHITE_ALPHA)) {
      if (!/var\(--[a-z0-9-]+,[^()]*$/.test(line.slice(0, match.index))) hits.push(`${path.relative(ROOT, file)}:${i + 1}`);
    }
  });

  return hits;
}

describe('best-media tint tokens (theme-safe white-alpha literals)', () => {
  it('should have 0 bare rgba(255,255,255,a) literals outside token definitions', () => {
    const files = [...listSources(path.join(ROOT, 'src')), path.join(ROOT, 'public/index.html')];
    assert.deepEqual(files.flatMap(findBare), []);
  });
});

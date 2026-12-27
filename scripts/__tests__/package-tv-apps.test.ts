import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { REPO_ROOT } from '#test-fixtures';
import { parseTvPackageArgs, runPackageTvApps } from '../package-tv-apps.ts';

describe('package-tv-apps script', () => {
  it('should parse --server and --out flags cleanly', () => {
    const parsed = parseTvPackageArgs(['--server', 'https://tv.example.com', '--out', 'dist/tv-out'], REPO_ROOT);
    assert.equal(parsed.serverUrl, 'https://tv.example.com');
    assert.ok(parsed.outRoot.endsWith(path.join('dist', 'tv-out')));
  });

  it('should package tizen .wgt and webos .ipk.zip archives', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-tv-pkg-'));
    try {
      const report = await runPackageTvApps(['--out', tmpDir], REPO_ROOT);
      assert.equal(report.ok, true);
      assert.equal(report.artifacts.length, 2);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});

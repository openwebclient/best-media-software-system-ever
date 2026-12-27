import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { REPO_ROOT } from '#test-fixtures';
import { composeTargetRelease } from '../composeRelease.ts';

describe('composeTargetRelease unit tests', () => {
  it('should reject missing repoRoot, targetId, or outDir', async () => {
    await assert.rejects(() => composeTargetRelease({}), /repoRoot, targetId, and outDir/);
  });

  it('should compose a hashed desktop-web release with version.json and sw.js', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-unit-compose-'));
    try {
      const res = await composeTargetRelease({
        repoRoot: REPO_ROOT,
        targetId: 'desktop-web',
        outDir: tmpDir,
        commitSha: '1234abcd5678ef00',
        ref: 'feat/test',
      });
      assert.equal(res.targetId, 'desktop-web');
      assert.equal(res.manifest.commitSha, '1234abcd5678ef00');
      const files = await fs.readdir(tmpDir);
      assert.ok(files.includes('index.html'));
      assert.ok(files.includes('version.json'));
      assert.ok(files.includes('sw.js'));
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});

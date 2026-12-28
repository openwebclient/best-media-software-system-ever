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
      const html = await fs.readFile(path.join(tmpDir, 'index.html'), 'utf8');
      assert.match(html, /id="build-once-app-shell-css"/);
      assert.match(html, /class="build-once-boot-shell"\s+data-boot-shell/);
      assert.match(html, /animation-delay:\s*180ms/);
      assert.equal(/Loading OpenClient Media\.\.\./i.test(html), false);
      assert.ok(files.includes('version.json'));
      assert.ok(files.includes('sw.js'));
      assert.ok(files.includes('manifest.webmanifest'));
      assert.ok(files.includes('icons'));
      const iconFiles = await fs.readdir(path.join(tmpDir, 'icons'));
      assert.ok(iconFiles.includes('icon-192.png'));
      assert.ok(iconFiles.includes('icon-512.png'));
      const sw = await fs.readFile(path.join(tmpDir, 'sw.js'), 'utf8');
      assert.match(sw, /openclient-offline-media-v1/);
      assert.match(sw, /manifest\.webmanifest/);
      assert.ok(files.includes('browserEntry.js'));
      assert.ok(files.some((f) => /^browserEntry\.[a-f0-9]{8}\.js$/.test(f)));
      const splitChunks = files.filter((f) => f.endsWith('.js') && f !== 'sw.js' && f !== 'openclient-config.js' && f !== 'browserEntry.js' && !/^browserEntry\.[a-f0-9]{8}\.js$/.test(f));
      assert.ok(splitChunks.length >= 1, `Expected split route chunks alongside browserEntry, got ${files.join(', ')}`);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});

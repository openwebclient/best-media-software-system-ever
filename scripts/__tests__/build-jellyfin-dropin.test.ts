import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { REPO_ROOT } from '#test-fixtures';
import { buildJellyfinDropin, parseDropinArgs } from '../build-jellyfin-dropin.ts';

describe('build-jellyfin-dropin script', () => {
  it('should parse --same-origin, --ui tv, and --server CLI flags cleanly', () => {
    const same = parseDropinArgs(['--same-origin', '--ui', 'tv'], REPO_ROOT);
    assert.equal(same.serverUrl, 'same-origin');
    assert.equal(same.uiMode, 'tv');

    const custom = parseDropinArgs(['--server', 'https://jf.example.com'], REPO_ROOT);
    assert.equal(custom.serverUrl, 'https://jf.example.com');
    assert.equal(custom.uiMode, 'web');
  });

  it('should compose a Jellyfin drop-in directory with openclient-config.js', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-dropin-unit-'));
    try {
      const report = await buildJellyfinDropin(['--same-origin', '--out', tmpDir], REPO_ROOT);
      assert.equal(report.ok, true);
      const cfg = await fs.readFile(path.join(tmpDir, 'openclient-config.js'), 'utf8');
      assert.match(cfg, /"serverUrl":"same-origin"/);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});

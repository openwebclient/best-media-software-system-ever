import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';

import {
  buildStoreZipArchive,
  packageTvTargetDirectory,
} from '../tvBundlePackager.ts';

describe('Zero-Dependency Smart TV Bundle Packager (.wgt / .ipk staging)', () => {
  it('should build a valid PKZIP archive containing config.xml and app files', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tv-pkg-'));
    const stageDir = path.join(tmpDir, 'tizen');
    const outArchive = path.join(tmpDir, 'out', 'openclient-tizen.wgt');

    try {
      await fs.mkdir(path.join(stageDir, 'src'), { recursive: true });
      await fs.writeFile(path.join(stageDir, 'config.xml'), '<widget id="org.openclient.tv"/>', 'utf8');
      await fs.writeFile(path.join(stageDir, 'index.html'), '<!doctype html>', 'utf8');
      await fs.writeFile(path.join(stageDir, 'src', 'app.js'), 'export const ok = true;', 'utf8');

      const res = await packageTvTargetDirectory(stageDir, outArchive);
      assert.equal(res.fileCount, 3);
      assert.ok(res.bytes > 100);

      const raw = await fs.readFile(outArchive);
      assert.equal(raw.readUInt32LE(0), 0x04034b50);
      assert.ok(raw.includes(Buffer.from('config.xml')));
      assert.ok(raw.includes(Buffer.from('src/app.js')));
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('should reject packaging an empty directory', async () => {
    const emptyDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tv-empty-'));
    try {
      await assert.rejects(
        () => packageTvTargetDirectory(emptyDir, path.join(emptyDir, 'empty.wgt')),
        /no files found/,
      );
      const emptyZip = buildStoreZipArchive([]);
      assert.equal(emptyZip.readUInt32LE(0), 0x06054b50);
    } finally {
      await fs.rm(emptyDir, { recursive: true, force: true });
    }
  });
});

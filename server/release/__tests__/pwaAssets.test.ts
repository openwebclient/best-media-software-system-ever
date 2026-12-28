import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  OFFLINE_MEDIA_CACHE_NAME,
  buildOfflineMediaServiceWorkerSource,
  buildWebAppManifest,
  emitPwaReleaseAssets,
} from '../pwaAssets.ts';

describe('pwaAssets', () => {
  it('builds a standalone installable Web App Manifest with 192x192 and 512x512 maskable icons', () => {
    const manifest = buildWebAppManifest({ displayName: 'OpenClient Cinema' });
    assert.equal(manifest.name, 'OpenClient Cinema');
    assert.equal(manifest.short_name, 'OpenClient');
    assert.equal(manifest.start_url, './');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.theme_color, '#0b0c10');
    assert.equal(manifest.background_color, '#0b0c10');
    assert.equal(manifest.icons.length, 2);
    assert.deepEqual(
      manifest.icons.map((i) => ({ sizes: i.sizes, purpose: i.purpose, src: i.src })),
      [
        { sizes: '192x192', purpose: 'any maskable', src: './icons/icon-192.png' },
        { sizes: '512x512', purpose: 'any maskable', src: './icons/icon-512.png' },
      ],
    );
  });

  it('additively wraps generateServiceWorkerSource with offline media cache preservation and routing', () => {
    const sw = buildOfflineMediaServiceWorkerSource({
      cacheVersion: 'sha-abc12345',
      precacheUrls: ['./', './index.html', './manifest.webmanifest'],
    });
    assert.match(sw, /openclient-shell-sha-abc12345/);
    assert.match(sw, new RegExp(OFFLINE_MEDIA_CACHE_NAME));
    assert.match(sw, /k !== CACHE_NAME && k !== OFFLINE_MEDIA_CACHE/);
    assert.match(sw, /isOfflineMediaRequest/);
    assert.ok(sw.indexOf('const url = new URL(req.url);') < sw.indexOf('if (isOfflineMediaRequest(req, url))'));
    assert.match(sw, /CACHE_OFFLINE_MEDIA/);
    assert.match(sw, /REMOVE_OFFLINE_MEDIA/);
    assert.match(sw, /manifest\.webmanifest/);
  });

  it('emits manifest.webmanifest, icon-192.png, icon-512.png, and sw.js into outDir', async () => {
    const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-pwa-assets-'));
    try {
      const res = await emitPwaReleaseAssets({
        outDir,
        targetConfig: { displayName: 'OpenClient Mobile' },
        cacheVersion: 'v1',
        precacheUrls: ['./', './index.html', './manifest.webmanifest'],
      });
      assert.equal(res.iconPaths.length, 2);

      const manifestRaw = await fs.readFile(path.join(outDir, 'manifest.webmanifest'), 'utf8');
      const parsed: unknown = JSON.parse(manifestRaw);
      assert.equal(typeof parsed, 'object');
      assert.equal(Reflect.get(parsed as object, 'display'), 'standalone');

      const icon192 = await fs.readFile(path.join(outDir, 'icons', 'icon-192.png'));
      const icon512 = await fs.readFile(path.join(outDir, 'icons', 'icon-512.png'));
      assert.deepEqual([...icon192.subarray(0, 4)], [137, 80, 78, 71]);
      assert.deepEqual([...icon512.subarray(0, 4)], [137, 80, 78, 71]);
      assert.equal(icon192.readUInt32BE(16), 192);
      assert.equal(icon512.readUInt32BE(16), 512);

      const sw = await fs.readFile(path.join(outDir, 'sw.js'), 'utf8');
      assert.match(sw, /openclient-offline-media-v1/);
    } finally {
      await fs.rm(outDir, { recursive: true, force: true });
    }
  });
});

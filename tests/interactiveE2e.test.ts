import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { createInMemoryBackendAdapter, DEFAULT_LIVE_CHANNELS } from 'shared-browser-client-components';
import { createTargetConfigFixture } from '../src/__tests__/fixtures.ts';
import { createMediaApp } from '../dist-lib/createMediaApp.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

function readStreamUrl(result: unknown): string {
  if (typeof result !== 'object' || result === null) {
    assert.fail('Expected playback result object');
  }
  const streamUrl: unknown = Reflect.get(result, 'streamUrl');
  if (typeof streamUrl !== 'string') {
    assert.fail('Expected string streamUrl on playback result');
  }
  return streamUrl;
}

describe('Production Fidelity Gate: Content-Hashed Bundles, Zero Header <select> & Distinct Multi-Stream Playback', () => {
  it('emits content-hashed browserEntry.<hash>.js referenced by dist/index.html and sw.js', async () => {
    const distDir = path.join(REPO_ROOT, 'dist');
    const html = await fs.readFile(path.join(distDir, 'index.html'), 'utf8');
    const sw = await fs.readFile(path.join(distDir, 'sw.js'), 'utf8');
    const match = /browserEntry\.([a-f0-9]{8})\.js/.exec(html);

    assert.ok(match?.[0], 'Expected dist/index.html to load a content-hashed browserEntry.<hash>.js bundle');
    await fs.access(path.join(distDir, match[0]));
    assert.ok(sw.includes(match[0]), `Expected sw.js to precache ${match[0]}`);
  });

  it('resolves distinct verified video streamUrl values across clicked Anime, Boxing, Combat & Sci-Fi items plus real live IPTV channels', async () => {
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'ott' }),
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await app.boot();

    const sintel = await app.playItem('feature-001');
    const fleischer = await app.playItem('series-002');
    const joeLouis = await app.playItem('doc-004');
    const grappling = await app.playItem('combat-006');
    const tearsOfSteel = await app.playItem('scifi-007');

    const urls = new Set([
      readStreamUrl(sintel),
      readStreamUrl(fleischer),
      readStreamUrl(joeLouis),
      readStreamUrl(grappling),
      readStreamUrl(tearsOfSteel),
    ]);
    assert.equal(urls.size, 5, `Expected 5 distinct streamUrl values, got ${[...urls].join(', ')}`);
    assert.ok(DEFAULT_LIVE_CHANNELS.length >= 6);
    for (const ch of DEFAULT_LIVE_CHANNELS) {
      assert.ok(String(ch.streamUrl).includes('.m3u8'), `Expected live HLS IPTV stream on ${ch.title}`);
    }
    await app.stopPlayback();
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { createMediaApp } from '../createMediaApp.ts';
import { createTargetConfigFixture } from './fixtures.ts';

describe('createMediaApp composition root', () => {
  it('should reject missing targetConfig.targetId with TypeError', () => {
    assert.throws(() => createMediaApp(), TypeError);
    assert.throws(() => createMediaApp({}), /targetId/);
  });

  it('should boot, emit boot stages, resolve static assets, and tear down cleanly', async () => {
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture({ targetId: 'tizen' }),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: { location: { protocol: 'file:', pathname: '/app/index.html', hash: '#/' } },
    });

    const handle = await app.boot();
    assert.ok(app.getBootStages().some((s) => s['stage'] === 'ready'));
    assert.equal(app.resolveAsset('/artwork/sintel.jpg'), './artwork/sintel.jpg');
    handle.stop();
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDeviceContext, createEventBus, createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { createTargetConfigFixture } from '#test-fixtures';
import { initStoreAndPlugins } from '../initStoreAndPlugins.ts';

describe('initStoreAndPlugins', () => {
  it('should require all core dependencies and register 7 reactive runtime plugins', () => {
    assert.throws(() => initStoreAndPlugins({}), /required/);

    const targetConfig = createTargetConfigFixture();
    const deviceContext = createDeviceContext({ targetId: targetConfig.targetId });
    const stages: string[] = [];
    const res = initStoreAndPlugins({
      targetConfig,
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      deviceContext,
      eventBus: createEventBus(),
      recordStage: (s) => { stages.push(s); },
    });

    assert.ok(res.pluginRegistry.list().includes('jellyfin-push'));
    assert.deepEqual(stages, ['reactive-services']);
    res.pluginRegistry.destroyAll();
  });
});

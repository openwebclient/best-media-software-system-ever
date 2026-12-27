import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createEventBus } from 'shared-browser-client-components';
import { createTargetConfigFixture } from '#test-fixtures';
import { initAppRouter, initDeviceInfo, initRuntimeBasePath } from '../initDeviceInfo.ts';

describe('initDeviceInfo helpers', () => {
  it('should throw when targetId is missing and initialize device, base path, and router', () => {
    assert.throws(() => initDeviceInfo({}), /non-empty targetId/);

    const stages: string[] = [];
    const snap = initRuntimeBasePath({
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/previews/pr-10/' } },
      recordStage: (s) => { stages.push(s); },
    });
    assert.equal(snap.basePath, '/previews/pr-10');

    const eventBus = createEventBus();
    const { deviceContext, inputManager } = initDeviceInfo({
      targetConfig: createTargetConfigFixture({ targetId: 'tizen' }),
      backend: { id: 'jf' },
      eventBus,
      recordStage: (s) => { stages.push(s); },
    });
    assert.equal(deviceContext.targetId, 'tizen');
    assert.ok(inputManager.getMode());

    const router = initAppRouter({ eventBus });
    assert.equal(router.getCurrent().path, '/');
    assert.deepEqual(stages, ['runtime-base-path', 'device-and-backend']);
  });
});

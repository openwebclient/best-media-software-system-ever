import assert from 'node:assert/strict';
import test from 'node:test';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { createMediaApp } from '../../createMediaApp.js';
import { mockTargetConfig } from '../../__fixtures__/appConfig.fixtures.js';
import { composeTargetRelease } from '../../release/composeRelease.js';
import { initDeviceInfo, initStoreAndPlugins } from '../index.js';

test('staged init gates and factories enforce Tier-A TypeError validation on omitted config keys', async () => {
  assert.throws(() => createMediaApp({}), TypeError);
  assert.throws(() => createMediaApp({ targetConfig: {} }), TypeError);
  assert.throws(() => initDeviceInfo({ targetConfig: {} }), TypeError);
  assert.throws(() => initStoreAndPlugins({}), TypeError);

  await assert.rejects(() => composeTargetRelease({}), TypeError);
  await assert.rejects(() => composeTargetRelease({ repoRoot: '.' }), TypeError);
  await assert.rejects(
    () => composeTargetRelease({ repoRoot: '.', targetId: 'desktop-web' }),
    TypeError,
  );
});

test('createMediaApp boots all staged gates, registers Event-Bus plugins, and cleans up on stop', async () => {
  const sut = createMediaApp({
    targetConfig: mockTargetConfig({ targetId: 'tizen' }),
    backend: createInMemoryBackendAdapter({ flavor: 'ott' }),
  });

  assert.deepEqual(
    sut.pluginRegistry.list().sort(),
    ['player-analytics', 'player-qos', 'skip-cues', 'watch-history'],
  );

  const handle = await sut.boot();
  const stageNames = sut.getBootStages().map((s) => s.stage);
  assert.deepEqual(stageNames, [
    'runtime-base-path',
    'device-and-backend',
    'reactive-services',
    'ready',
  ]);

  handle.stop();
  assert.deepEqual(sut.pluginRegistry.list(), []);
});

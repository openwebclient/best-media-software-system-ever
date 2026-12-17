import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  createInMemoryBackendAdapter,
  type TelemetryEnvelope,
} from 'shared-browser-client-components';
import type { ComposedBackendAdapter } from '../../types.ts';
import { createTargetConfigFixture } from '../../__tests__/fixtures.ts';
import { createMediaApp } from '../../createMediaApp.ts';
import { createMediaActionsController } from '../../controllers/mediaActionsController.ts';
import { initDeviceInfo, initStoreAndPlugins } from '../index.ts';

describe('Staged Init Pipeline & Plugin Registration (RFC-001 §9.3)', () => {
  let backend: ComposedBackendAdapter;

  beforeEach(() => {
    backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
  });

  it('should enforce Tier-A TypeError validation on missing required config keys', () => {
    assert.throws(() => createMediaApp({}), TypeError);
    assert.throws(() => initDeviceInfo({}), TypeError);
    assert.throws(() => initStoreAndPlugins({}), TypeError);
    assert.throws(() => Reflect.apply(createMediaActionsController, undefined, [{}]), TypeError);
  });

  it('should boot staged gates, register all 7 Event-Bus plugins, execute plugin hooks, and destroy plugins on stop()', async () => {
    const sinkEvents: TelemetryEnvelope[] = [];
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend,
      telemetrySinks: [(ev) => sinkEvents.push(ev)],
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });

    const handle = await app.boot();
    assert.deepEqual(
      app.pluginRegistry.list().sort(),
      [
        'app-analytics',
        'jellyfin-push',
        'player-analytics',
        'player-qos',
        'skip-cues',
        'stream-keep-alive',
        'watch-history',
      ],
    );
    assert.ok(app.getBootStages().some((s) => s.stage === 'ready'));
    assert.ok(sinkEvents.some((e) => e.eventName === 'app:ready'));

    // Screen view analytics fires automatically on route navigation via app-analytics plugin
    app.router.navigate('/history');
    assert.ok(
      sinkEvents.some(
        (e) => e.eventName === 'navigation:screen_view' && e.properties.path === '/history',
      ),
    );

    // Exercise player-qos, watch-history, skip-cues, stream-keep-alive, and jellyfin-push hooks
    const currentState = app.store.getState();
    const hero = currentState.catalog.hero;
    assert.ok(hero && typeof hero['id'] === 'string');
    const heroId = hero['id'];
    await app.playItem(heroId);
    app.eventBus.emit('playback:stall', { itemId: heroId, qos: { rebufferCount: 1 } });
    app.eventBus.emit('playback:timeupdate', { itemId: heroId, positionSec: 30, durationSec: 120 });
    app.eventBus.emit('jellyfin:syncplay', { GroupId: 'g-1' });
    await app.stopPlayback();

    assert.ok(sinkEvents.some((e) => e.eventName.startsWith('qos:')));

    handle.stop();
    assert.deepEqual(app.pluginRegistry.list(), []);
  });
});

import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-contract';
import type { TelemetryEnvelope } from '@openwebclient/core';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture } from '#test-fixtures';
import type { ComposedBackendAdapter } from '#types';

describe('Staged Init Pipeline & Plugin Registration (RFC-001 §9.3 Integration)', () => {
  let backend: ComposedBackendAdapter;

  beforeEach(() => {
    backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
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
    assert.ok(app.getBootStages().some((s) => s['stage'] === 'ready'));
    assert.ok(sinkEvents.some((e) => e.eventName === 'app:ready'));

    app.router.navigate('/history');
    assert.ok(
      sinkEvents.some(
        (e) => e.eventName === 'navigation:screen_view' && e.properties['path'] === '/history',
      ),
    );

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

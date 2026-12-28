import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-contract';
import { createEventBus } from '@openwebclient/core';
import { createDeviceContext } from '@openwebclient/platform';
import { createTargetConfigFixture } from '#test-fixtures';
import { createMediaServices } from '../createMediaServices.ts';
import { hydrateFromBackend } from '../hydrateBackend.ts';

describe('hydrateFromBackend unit tests', () => {
  it('should populate store catalog, libraries, profiles, and gracefully ignore optional failures', async () => {
    const targetConfig = createTargetConfigFixture();
    const backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
    backend.admin.getServerInfo = async () => { throw new Error('admin offline'); };
    const eventBus = createEventBus();
    const services = createMediaServices({
      targetConfig,
      backend,
      deviceContext: createDeviceContext({ targetId: targetConfig.targetId }),
      eventBus,
    });

    await hydrateFromBackend({ backend, store: services.store, syncPlay: services.syncPlay, cast: services.cast });
    const state = services.store.getState();
    assert.ok(state.libraries.length > 0);
    assert.equal(state.adminInfo, null);
    assert.ok(state.profiles.items.length > 0);
  });

  it('should hydrate catalog, libraries, liveTv, syncPlay, cast, and adminInfo for Jellyfin backends', async () => {
    const backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
    const services = createMediaServices({
      targetConfig: createTargetConfigFixture(),
      backend,
      deviceContext: createDeviceContext({ targetId: 'desktop-web' }),
      eventBus: createEventBus(),
    });

    await hydrateFromBackend({ backend, store: services.store, syncPlay: services.syncPlay, cast: services.cast });
    const state = services.store.getState();
    assert.ok(state.catalog.hero);
    assert.ok(state.libraries.length > 0);
    assert.ok(state.profiles.items.length > 0);
    assert.ok(state.liveTv.channels.length > 0);
    assert.ok(state.adminInfo);
  });

  it('should skip unsupported Live TV, DVR, admin, syncPlay, and cast queries when backend capabilities are disabled', async () => {
    const ottBackend = createInMemoryBackendAdapter({ flavor: 'ott' });
    const minimalBackend = {
      ...ottBackend,
      capabilities: {
        ...ottBackend.capabilities,
        liveTvEpg: false,
        dvrTimers: false,
        serverAdmin: false,
        syncPlay: false,
        remoteCast: false,
      },
    };
    const services = createMediaServices({
      targetConfig: createTargetConfigFixture(),
      backend: minimalBackend,
      deviceContext: createDeviceContext({ targetId: 'desktop-web' }),
      eventBus: createEventBus(),
    });

    await hydrateFromBackend({ backend: minimalBackend, store: services.store, syncPlay: services.syncPlay, cast: services.cast });
    const state = services.store.getState();
    assert.ok(state.catalog.hero);
    assert.deepEqual(state.liveTv, { channels: [], programs: [], timers: [] });
    assert.equal(state.adminInfo, null);
  });

  it('should degrade gracefully when optional admin, syncPlay, or cast discovery calls reject', async () => {
    const backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
    const services = createMediaServices({
      targetConfig: createTargetConfigFixture(),
      backend,
      deviceContext: createDeviceContext({ targetId: 'desktop-web' }),
      eventBus: createEventBus(),
    });

    await hydrateFromBackend({
      backend: {
        ...backend,
        admin: { ...backend.admin, getServerInfo: async () => { throw new Error('admin unavailable'); } },
      },
      store: services.store,
      syncPlay: { ...services.syncPlay, refreshGroups: async () => { throw new Error('syncplay offline'); } },
      cast: { ...services.cast, discoverSessions: async () => { throw new Error('cast timeout'); } },
    });

    const finalState = services.store.getState();
    assert.equal(finalState.adminInfo, null);
    assert.ok(finalState.catalog.hero);
  });
});

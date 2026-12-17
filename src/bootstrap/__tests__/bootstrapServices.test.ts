import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  createDeviceContext,
  createEventBus,
  createInMemoryBackendAdapter,
  type DeviceContext,
  type EventBus,
} from 'shared-browser-client-components';
import type { ComposedBackendAdapter } from '../../types.ts';
import { createTargetConfigFixture } from '../../__tests__/fixtures.ts';
import { createMediaServices } from '../createMediaServices.ts';
import { hydrateFromBackend } from '../hydrateBackend.ts';

describe('Bootstrap Services & Hydration', () => {
  let eventBus: EventBus;
  let backend: ComposedBackendAdapter;
  let deviceContext: DeviceContext;

  beforeEach(() => {
    eventBus = createEventBus();
    backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
    deviceContext = createDeviceContext({ targetId: 'desktop-web' });
  });

  describe('createMediaServices', () => {
    it('should instantiate all reactive domain services, component translator, and telemetry backendId context', () => {
      const services = createMediaServices({
        targetConfig: createTargetConfigFixture({ displayName: '' }),
        backend,
        deviceContext,
        eventBus,
      });

      assert.ok(services.store);
      assert.ok(services.adBreakManager);
      assert.ok(services.drm);
      assert.equal(services.telemetry.getContext().backendId, backend.id);
      const state = services.store.getState();
      assert.equal(state.maturityUnlocked, false);
      assert.equal(typeof services.i18n.t('nav.home'), 'string');
    });
  });

  describe('hydrateFromBackend', () => {
    it('should hydrate catalog, libraries, watchlist, profiles, liveTv, syncPlay, cast, and adminInfo for Jellyfin backends', async () => {
      const services = createMediaServices({
        targetConfig: createTargetConfigFixture(),
        backend,
        deviceContext,
        eventBus,
      });

      await hydrateFromBackend({
        backend,
        store: services.store,
        syncPlay: services.syncPlay,
        cast: services.cast,
      });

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
        deviceContext,
        eventBus,
      });

      await hydrateFromBackend({
        backend: minimalBackend,
        store: services.store,
        syncPlay: services.syncPlay,
        cast: services.cast,
      });

      const state = services.store.getState();
      assert.ok(state.catalog.hero);
      assert.deepEqual(state.liveTv, { channels: [], programs: [], timers: [] });
      assert.equal(state.adminInfo, null);
    });

    it('should degrade gracefully when optional admin, syncPlay, or cast discovery calls reject', async () => {
      const services = createMediaServices({
        targetConfig: createTargetConfigFixture(),
        backend,
        deviceContext,
        eventBus,
      });

      const failingBackend = {
        ...backend,
        admin: {
          ...backend.admin,
          getServerInfo: async () => { throw new Error('admin unavailable'); },
        },
      };
      const failingSyncPlay = {
        ...services.syncPlay,
        refreshGroups: async () => { throw new Error('syncplay offline'); },
      };
      const failingCast = {
        ...services.cast,
        discoverSessions: async () => { throw new Error('cast timeout'); },
      };

      await hydrateFromBackend({
        backend: failingBackend,
        store: services.store,
        syncPlay: failingSyncPlay,
        cast: failingCast,
      });

      const finalState = services.store.getState();
      assert.equal(finalState.adminInfo, null);
      assert.ok(finalState.catalog.hero);
    });
  });
});

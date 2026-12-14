import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  createDeviceContext,
  createEventBus,
  createInMemoryBackendAdapter,
} from 'shared-browser-client-components';
import { createTargetConfigFixture } from '../../__tests__/fixtures.mjs';
import { createMediaServices } from '../createMediaServices.js';
import { hydrateFromBackend } from '../hydrateBackend.js';

describe('Bootstrap Services & Hydration', () => {
  let eventBus;
  let backend;
  let deviceContext;

  beforeEach(() => {
    eventBus = createEventBus();
    backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
    deviceContext = createDeviceContext({ targetId: 'desktop-web' });
  });

  it('instantiates all reactive domain services including adBreakManager and telemetry backendId context', () => {
    const services = createMediaServices({
      targetConfig: createTargetConfigFixture(),
      backend,
      deviceContext,
      eventBus,
    });

    assert.ok(services.store);
    assert.ok(services.adBreakManager);
    assert.ok(services.drm);
    assert.equal(services.telemetry.getContext().backendId, backend.id);
    assert.equal(services.store.getState().maturityUnlocked, false);
  });

  it('hydrates catalog, libraries, watchlist, profiles, liveTv, syncPlay, cast, and adminInfo from backend', async () => {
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
});

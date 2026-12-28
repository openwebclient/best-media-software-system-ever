import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-contract';
import { createEventBus } from '@openwebclient/core';
import { createDeviceContext } from '@openwebclient/platform';
import { selectStoreState } from '#selectors';
import { createTargetConfigFixture } from '#test-fixtures';
import { createMediaServices } from '../createMediaServices.ts';

describe('createMediaServices', () => {
  it('should wire store, i18n, featureFlags, telemetry, and media controllers', () => {
    const targetConfig = createTargetConfigFixture({ targetId: 'desktop-web', featureFlags: { customFlag: true } });
    const backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
    const eventBus = createEventBus();
    const deviceContext = createDeviceContext({ targetId: targetConfig.targetId });

    const services = createMediaServices({ targetConfig, backend, deviceContext, eventBus });
    assert.equal(services.featureFlags.getAll()['customFlag'], true);
    assert.equal(selectStoreState(services.store).selectedPlanId, 'free');
    assert.equal(services.i18n.getLocale(), 'en-US');
  });

  it('should instantiate all reactive domain services, component translator, and telemetry backendId context', () => {
    const backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
    const services = createMediaServices({
      targetConfig: createTargetConfigFixture({ displayName: '' }),
      backend,
      deviceContext: createDeviceContext({ targetId: 'desktop-web' }),
      eventBus: createEventBus(),
    });

    assert.ok(services.store);
    assert.ok(services.adBreakManager);
    assert.ok(services.drm);
    assert.equal(services.telemetry.getContext()['backendId'], backend.id);
    assert.equal(selectStoreState(services.store).maturityUnlocked, false);
    assert.equal(typeof services.i18n.t('nav.home'), 'string');
  });
});

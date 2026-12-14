import {
  createAccessibilityAnnouncer,
  createAdBreakManager,
  createAudioQueue,
  createCastController,
  createDefaultClientState,
  createDownloadManager,
  createDrmController,
  createErrorManager,
  createFeatureFlags,
  createI18n,
  createPlaybackEngine,
  createReactiveStore,
  createSyncPlayController,
  createTelemetryPipeline,
} from 'shared-browser-client-components';

/**
 * Instantiates all reactive domain services for a composed media application,
 * wiring each controller to the shared `eventBus`, `deviceContext`, and injected `backend`.
 */
export function createMediaServices({
  targetConfig,
  backend,
  deviceContext,
  eventBus,
  telemetrySinks = [],
}) {
  const initialState = createDefaultClientState();
  initialState.featureFlags = { ...(targetConfig.featureFlags || {}) };
  initialState.libraries = [];
  initialState.liveTv = { channels: [], programs: [], timers: [] };
  initialState.adminInfo = null;
  initialState.maturityUnlocked = false;
  initialState.privacy = { doNotSell: false };
  initialState.selectedPlanId = 'free';

  const store = createReactiveStore({ initialState, eventBus });
  const featureFlags = createFeatureFlags({
    defaults: { multiProfile: true, skipIntro: true, upNext: true },
    platformOverrides: targetConfig.featureFlags || {},
    eventBus,
  });
  const i18n = createI18n({ locale: 'en-US', eventBus });
  const telemetry = createTelemetryPipeline({
    deviceContext,
    sinks: telemetrySinks,
    eventBus,
    initialContext: { backendId: backend.id },
  });
  const announcer = createAccessibilityAnnouncer({ eventBus });
  const errorManager = createErrorManager({ eventBus, store });
  const drm = createDrmController({ deviceContext, eventBus });
  const adBreakManager = createAdBreakManager({ eventBus });
  const playback = createPlaybackEngine({ deviceContext, eventBus, store });
  const audioQueue = createAudioQueue({ eventBus });
  const syncPlay = createSyncPlayController({ backend, eventBus });
  const downloads = createDownloadManager({ backend, eventBus });
  const cast = createCastController({ backend, eventBus });

  return {
    store,
    featureFlags,
    i18n,
    telemetry,
    announcer,
    errorManager,
    drm,
    adBreakManager,
    playback,
    audioQueue,
    syncPlay,
    downloads,
    cast,
  };
}

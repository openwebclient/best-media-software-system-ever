import {
  createAccessibilityAnnouncer,
  createAdBreakManager,
  createAudioQueue,
  createCastController,
  createConsentManager,
  createDeepLinkCoordinator,
  createDefaultClientState,
  createDownloadManager,
  createDrmController,
  createErrorManager,
  createFeatureFlags,
  createI18n,
  createIapBillingAdapter,
  createPageStateSaver,
  createPersistedStorage,
  createPlaybackEngine,
  createPwaManager,
  createReactiveStore,
  createSeoMetadataManager,
  createServerRegistry,
  createSyncPlayController,
  createTelemetryPipeline,
  createThemeManager,
  createTtsEngine,
  setComponentTranslator,
  type DeviceContext,
  type EventBus,
  type TelemetryEnvelope,
} from 'shared-browser-client-components';
import type {
  ComposedBackendAdapter,
  ComposerState,
  MediaServicesBundle,
  TargetConfig,
} from '../types.ts';

/** Target, backend, device, and telemetry inputs used to construct the media services bundle. */
export interface CreateMediaServicesOptions {
  targetConfig: TargetConfig;
  backend: ComposedBackendAdapter;
  deviceContext: DeviceContext;
  eventBus: EventBus;
  telemetrySinks?: ReadonlyArray<(envelope: TelemetryEnvelope) => void>;
}

export function createMediaServices({
  targetConfig,
  backend,
  deviceContext,
  eventBus,
  telemetrySinks = [],
}: CreateMediaServicesOptions): MediaServicesBundle {
  const initialState: ComposerState = {
    ...createDefaultClientState(),
    featureFlags: { ...(targetConfig.featureFlags || {}) },
    libraries: [],
    liveTv: { channels: [], programs: [], timers: [] },
    adminInfo: null,
    maturityUnlocked: false,
    privacy: { doNotSell: false },
    selectedPlanId: 'free',
  };

  const store = createReactiveStore<ComposerState>({ initialState, eventBus });
  const i18n = createI18n({ locale: 'en-US', eventBus });
  setComponentTranslator((key, params) => i18n.t(key, params));

  const storage = createPersistedStorage({ namespace: `openclient:${targetConfig.targetId}` });

  return {
    store,
    featureFlags: createFeatureFlags({
      defaults: { multiProfile: true, skipIntro: true, upNext: true, 'displayMatrix.strictBinding': true },
      platformOverrides: targetConfig.featureFlags || {},
      eventBus,
    }),
    i18n,
    telemetry: createTelemetryPipeline({
      deviceContext,
      sinks: telemetrySinks,
      eventBus,
      initialContext: { backendId: backend.id },
    }),
    announcer: createAccessibilityAnnouncer({ eventBus }),
    errorManager: createErrorManager({ eventBus, store }),
    drm: createDrmController({ deviceContext, eventBus }),
    adBreakManager: createAdBreakManager({ eventBus }),
    playback: createPlaybackEngine({ deviceContext, eventBus, store }),
    audioQueue: createAudioQueue({ eventBus }),
    syncPlay: createSyncPlayController({ backend, eventBus }),
    downloads: createDownloadManager({ backend, eventBus }),
    cast: createCastController({ backend, eventBus }),
    deepLinks: createDeepLinkCoordinator({ eventBus }),
    pageState: createPageStateSaver(),
    billing: createIapBillingAdapter({ targetId: targetConfig.targetId }),
    storage,
    seo: createSeoMetadataManager({ siteName: targetConfig.displayName || 'OpenClient Media' }),
    serverRegistry: createServerRegistry({ storage }),
    themeManager: createThemeManager({ themeId: 'jellyfin-dark' }),
    consentManager: createConsentManager({ eventBus }),
    pwa: createPwaManager({ eventBus }),
    tts: createTtsEngine({ enabled: Boolean(deviceContext.isTTSEnabled), locale: i18n.getLocale(), eventBus }),
  };
}

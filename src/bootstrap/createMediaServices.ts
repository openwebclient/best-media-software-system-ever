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
  const base = createDefaultClientState();
  const initialState: ComposerState = {
    ...base,
    featureFlags: { ...(targetConfig.featureFlags || {}) },
    libraries: [],
    liveTv: { channels: [], programs: [], timers: [] },
    adminInfo: null,
    maturityUnlocked: false,
    privacy: { doNotSell: false },
    selectedPlanId: 'free',
  };

  const store = createReactiveStore<ComposerState>({ initialState, eventBus });
  const featureFlags = createFeatureFlags({
    defaults: { multiProfile: true, skipIntro: true, upNext: true },
    platformOverrides: targetConfig.featureFlags || {},
    eventBus,
  });
  const i18n = createI18n({ locale: 'en-US', eventBus });
  setComponentTranslator((key, params) => i18n.t(key, params));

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

  const deepLinks = createDeepLinkCoordinator({ eventBus });
  const pageState = createPageStateSaver();
  const billing = createIapBillingAdapter({ targetId: targetConfig.targetId });
  const storage = createPersistedStorage({ namespace: `openclient:${targetConfig.targetId}` });
  const seo = createSeoMetadataManager({ siteName: targetConfig.displayName || 'OpenClient Media' });

  const serverRegistry = createServerRegistry({ storage });
  const themeManager = createThemeManager({ themeId: 'jellyfin-dark' });
  const consentManager = createConsentManager({ eventBus });
  const pwa = createPwaManager({ eventBus });
  const tts = createTtsEngine({
    enabled: Boolean(deviceContext.isTTSEnabled),
    locale: i18n.getLocale(),
    eventBus,
  });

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
    deepLinks,
    pageState,
    billing,
    storage,
    seo,
    serverRegistry,
    themeManager,
    consentManager,
    pwa,
    tts,
  };
}

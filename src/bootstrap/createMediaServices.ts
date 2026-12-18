import * as sbc from 'shared-browser-client-components';
import type { DeviceContext, EventBus, TelemetryEnvelope } from 'shared-browser-client-components';
import type { ComposedBackendAdapter, ComposerState, MediaServicesBundle, TargetConfig } from '../types.ts';

/** Target, backend, device, and telemetry inputs used to construct the media services bundle. */
export interface CreateMediaServicesOptions {
  targetConfig: TargetConfig;
  backend: ComposedBackendAdapter;
  deviceContext: DeviceContext;
  eventBus: EventBus;
  telemetrySinks?: ReadonlyArray<(envelope: TelemetryEnvelope) => void>;
}

export function createMediaServices({
  targetConfig, backend, deviceContext, eventBus, telemetrySinks = [],
}: CreateMediaServicesOptions): MediaServicesBundle {
  const initialState: ComposerState = {
    ...sbc.createDefaultClientState(),
    featureFlags: { ...(targetConfig.featureFlags || {}) },
    libraries: [], liveTv: { channels: [], programs: [], timers: [] },
    adminInfo: null, maturityUnlocked: false, privacy: { doNotSell: false }, selectedPlanId: 'free',
  };

  const store = sbc.createReactiveStore<ComposerState>({ initialState, eventBus });
  const i18n = sbc.createI18n({ locale: 'en-US', eventBus });
  sbc.setComponentTranslator((key, params) => i18n.t(key, params));

  const storage = sbc.createPersistedStorage({ namespace: `openclient:${targetConfig.targetId}` });

  return {
    store, i18n, storage,
    featureFlags: sbc.createFeatureFlags({ defaults: { multiProfile: true, skipIntro: true, upNext: true, 'displayMatrix.strictBinding': true }, platformOverrides: targetConfig.featureFlags || {}, eventBus }),
    telemetry: sbc.createTelemetryPipeline({ deviceContext, sinks: telemetrySinks, eventBus, initialContext: { backendId: backend.id } }),
    announcer: sbc.createAccessibilityAnnouncer({ eventBus }),
    errorManager: sbc.createErrorManager({ eventBus, store }),
    drm: sbc.createDrmController({ deviceContext, eventBus }),
    adBreakManager: sbc.createAdBreakManager({ eventBus }),
    playback: sbc.createPlaybackEngine({ deviceContext, eventBus, store }),
    audioQueue: sbc.createAudioQueue({ eventBus }),
    syncPlay: sbc.createSyncPlayController({ backend, eventBus }),
    downloads: sbc.createDownloadManager({ backend, eventBus }),
    cast: sbc.createCastController({ backend, eventBus }),
    deepLinks: sbc.createDeepLinkCoordinator({ eventBus }),
    pageState: sbc.createPageStateSaver(),
    billing: sbc.createIapBillingAdapter({ targetId: targetConfig.targetId }),
    seo: sbc.createSeoMetadataManager({ siteName: targetConfig.displayName || 'OpenClient Media' }),
    serverRegistry: sbc.createServerRegistry({ storage }),
    themeManager: sbc.createThemeManager({ themeId: 'jellyfin-dark' }),
    consentManager: sbc.createConsentManager({ eventBus }),
    pwa: sbc.createPwaManager({ eventBus }),
    tts: sbc.createTtsEngine({ enabled: Boolean(deviceContext.isTTSEnabled), locale: i18n.getLocale(), eventBus }),
  };
}

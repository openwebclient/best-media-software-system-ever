import { createServerRegistry } from '@openwebclient/backend-contract';
import * as core from '@openwebclient/core';
import { createTtsEngine } from '@openwebclient/device-profiles/oem-hooks';
import { createAdBreakManager } from '@openwebclient/media-ads/adBreakManager';
import * as media from '@openwebclient/media-core';
import { createSyncPlayController } from '@openwebclient/media-syncplay/syncPlayController';
import * as plat from '@openwebclient/platform';
import { createIapBillingAdapter } from '@openwebclient/platform-billing';
import { setComponentTranslator } from '@openwebclient/ui-kit';
import type { ComposedBackendAdapter, ComposerState, MediaServicesBundle, TargetConfig } from '#types';

/** Target, backend, device, and telemetry inputs used to construct the media services bundle. */
export interface CreateMediaServicesOptions {
  targetConfig: TargetConfig;
  backend: ComposedBackendAdapter;
  deviceContext: plat.DeviceContext;
  eventBus: core.EventBus;
  telemetrySinks?: ReadonlyArray<(envelope: core.TelemetryEnvelope) => void>;
}

export const createMediaServices = ({
  targetConfig, backend, deviceContext, eventBus, telemetrySinks = [],
}: CreateMediaServicesOptions): MediaServicesBundle => {
  const initialState: ComposerState = {
    ...core.createDefaultClientState(),
    featureFlags: { ...(targetConfig.featureFlags || {}) },
    libraries: [], liveTv: { channels: [], programs: [], timers: [] },
    adminInfo: null, maturityUnlocked: false, privacy: { doNotSell: false }, selectedPlanId: 'free',
  };

  const store = core.createReactiveStore<ComposerState>({ initialState, eventBus });
  const i18n = core.createI18n({ locale: 'en-US', eventBus });
  setComponentTranslator((key, params) => i18n.t(key, params));

  const storage = core.createPersistedStorage({ namespace: `openclient:${targetConfig.targetId}` });
  const eb = { eventBus }, be = { backend, eventBus };

  return {
    store, i18n, storage,
    featureFlags: core.createFeatureFlags({ defaults: { multiProfile: true, skipIntro: true, upNext: true, 'displayMatrix.strictBinding': true }, platformOverrides: targetConfig.featureFlags || {}, eventBus }),
    telemetry: core.createTelemetryPipeline({ deviceContext, sinks: telemetrySinks, eventBus, initialContext: { backendId: backend.id } }),
    announcer: core.createAccessibilityAnnouncer(eb),
    errorManager: core.createErrorManager({ eventBus, store }),
    adBreakManager: createAdBreakManager(eb),
    playback: media.createPlaybackEngine({ deviceContext, eventBus, store }),
    audioQueue: media.createAudioQueue(eb),
    syncPlay: createSyncPlayController(be),
    downloads: media.createDownloadManager(be),
    cast: media.createCastController(be),
    deepLinks: core.createDeepLinkCoordinator(eb),
    pageState: core.createPageStateSaver(),
    billing: createIapBillingAdapter({ targetId: targetConfig.targetId }),
    seo: core.createSeoMetadataManager({ siteName: targetConfig.displayName || 'OpenClient Media' }),
    serverRegistry: createServerRegistry({ storage }),
    themeManager: core.createThemeManager({ themeId: 'jellyfin-dark' }),
    consentManager: core.createConsentManager(eb),
    pwa: core.createPwaManager(eb),
    tts: createTtsEngine({ enabled: Boolean(deviceContext.isTTSEnabled), locale: i18n.getLocale(), eventBus }),
  };
};

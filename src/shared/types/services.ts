import type { ClientRouter } from '@build-once-spa/client-router';
import type { ServerRegistry } from '@openwebclient/backend-contract';
import type {
  MediaEpisode,
  MediaItem,
  PlaybackInfoResult,
  ProfileRecord,
} from '@openwebclient/data-types';
import type {
  AccessibilityAnnouncer,
  ConsentManager,
  DeepLinkCoordinator,
  EventBus,
  FeatureFlags,
  I18nInstance,
  PageStateSaver,
  PersistedStorage,
  PluginRegistry,
  PwaManager,
  ReactiveStore,
  SeoMetadataManager,
  TelemetryPipeline,
  ThemeManager,
  createErrorManager,
} from '@openwebclient/core';
import type { TtsEngine } from '@openwebclient/device-profiles/oem-hooks';
import type { createAdBreakManager } from '@openwebclient/media-ads/adBreakManager';
import type {
  PlaybackEngine,
  createAudioQueue,
  createCastController,
  createDownloadManager,
} from '@openwebclient/media-core';
import type { createSyncPlayController } from '@openwebclient/media-syncplay/syncPlayController';
import type { DeviceContext } from '@openwebclient/platform/types';
import type { InputManager } from '@openwebclient/platform/input';
import type { IapBillingAdapter } from '@openwebclient/platform-billing';
import type { ComposedBackendAdapter, ComposerState, TargetConfig } from './appState.ts';

/** Failure reasons reported when direct-loading `/player/:id` cannot resolve playable media. */
export type PlayerRouteHydrationReason =
  | 'empty-id' | 'not-found' | 'stream-unavailable' | 'maturity-blocked' | 'load-failed';

/** Result of hydrating player playback state from a direct-loaded route parameter. */
export interface PlayerRouteHydrationResult {
  readonly ok: boolean;
  readonly itemId: string;
  readonly reason?: PlayerRouteHydrationReason;
}

/** Aggregated singleton services instantiated for a composed media client runtime. */
export interface MediaServicesBundle {
  store: ReactiveStore<ComposerState>;
  featureFlags: FeatureFlags;
  i18n: I18nInstance;
  telemetry: TelemetryPipeline;
  announcer: AccessibilityAnnouncer;
  errorManager: ReturnType<typeof createErrorManager>;
  drm?: { probeSupportedKeySystem?: () => Promise<unknown> } | null;
  adBreakManager: ReturnType<typeof createAdBreakManager>;
  playback: PlaybackEngine;
  audioQueue: ReturnType<typeof createAudioQueue>;
  syncPlay: ReturnType<typeof createSyncPlayController>;
  downloads: ReturnType<typeof createDownloadManager>;
  cast: ReturnType<typeof createCastController>;
  deepLinks: DeepLinkCoordinator;
  pageState: PageStateSaver;
  billing: IapBillingAdapter;
  storage: PersistedStorage;
  seo: SeoMetadataManager;
  serverRegistry: ServerRegistry;
  themeManager: ThemeManager;
  consentManager: ConsentManager;
  pwa: PwaManager;
  tts: TtsEngine;
}

/** Optional per-track audio stream descriptor attached to playback payloads. */
export interface PlaybackAudioTrackDescriptor {
  readonly id?: string; readonly index?: number; readonly language?: string;
  readonly label?: string; readonly displayTitle?: string; readonly codec?: string; readonly isDefault?: boolean;
}

/** Optional per-track subtitle delivery and server burn-in metadata attached to playback payloads. */
export interface PlaybackSubtitleTrackDescriptor extends PlaybackAudioTrackDescriptor {
  readonly deliveryUrl?: string; readonly fallbackUrls?: ReadonlyArray<string>;
  readonly requiresServerBurnIn?: boolean; readonly isExternal?: boolean;
}

/** Extended playback info carrying optional Jellyfin/backend sidecar subtitle URLs and burn-in flags. */
export interface PlaybackInfoWithSubtitles extends PlaybackInfoResult {
  subtitlesUrl?: string | null;
  subtitleFallbackUrls?: ReadonlyArray<string>;
  subtitleRequiresServerBurnIn?: boolean;
  audioTrackDescriptors?: ReadonlyArray<PlaybackAudioTrackDescriptor>;
  subtitleTrackDescriptors?: ReadonlyArray<PlaybackSubtitleTrackDescriptor>;
}

/** Public composer application facade exposing services, lifecycle hooks, and domain actions. */
export interface ComposerApp extends MediaServicesBundle {
  targetConfig: TargetConfig;
  backend: ComposedBackendAdapter;
  runtimeSnapshot: Record<string, unknown>;
  deviceContext: DeviceContext;
  eventBus: EventBus;
  pluginRegistry: PluginRegistry;
  inputManager: InputManager;
  router: ClientRouter;
  notificationAutoDismissMs: number;
  boot(): Promise<{ stop(): void; dispose(): Promise<void> }>;
  hydrateFromBackend(): Promise<void>;
  resolveAsset(assetPath: string): string;
  getBootStages(): Array<Record<string, unknown>>;
  getLastPlaybackInfo(): PlaybackInfoWithSubtitles | null;
  setLastPlaybackInfo?(info: PlaybackInfoWithSubtitles | null): void;
  openItemDetails(itemId: string): Promise<unknown>;
  openLibraryDetails(libraryId: string): Promise<unknown>;
  playItem(itemId: string, opts?: { upNextItem?: Record<string, unknown> | null }): Promise<unknown>;
  hydratePlayerRoute(itemId: string): Promise<PlayerRouteHydrationResult>;
  playEpisode(item: { id?: string; episodes?: MediaEpisode[] } | null | undefined, episode: MediaEpisode | null | undefined): Promise<unknown>;
  playNetworkUrl(rawUrl: string, opts?: { streamGatewayUrl?: string | null; autoplay?: boolean; title?: string; isLive?: boolean }): Promise<unknown>;
  stopPlayback(): Promise<unknown>;
  searchCatalog(query: string): Promise<MediaItem[]>;
  toggleWatchlist(item: { id: string; title?: string }): Promise<MediaItem[]>;
  scheduleRecording(args: { programId?: string; channelId?: string; name?: string }): Promise<unknown>;
  cancelRecording(timerId: string): Promise<unknown>;
  triggerLibraryScan(): Promise<unknown>;
  setLocale(nextLocale: string): { locale: string; dir: 'ltr' | 'rtl' };
  selectProfile(profileId: string): Promise<string>;
  upsertProfile(profile: ProfileRecord): Promise<ProfileRecord>;
  removeProfile(profileId: string): Promise<ProfileRecord[]>;
  verifyMaturityPin(pin: string): { verified: boolean };
  submitAuth(args?: { mode?: string; email?: string; password?: string; code?: string }): Promise<unknown>;
  selectPlan(planId: string): { planId: string };
  clearWatchHistory(): Promise<unknown>;
  clearSearchHistory(): { cleared: boolean };
  setDoNotSell(enabled?: boolean): { doNotSell: boolean };
}

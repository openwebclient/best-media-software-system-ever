import type {
  AccessibilityAnnouncer,
  BackendCapabilities,
  CastBackendLike,
  ClientRouter,
  DeviceContext,
  DownloadBackendLike,
  DrmConfigInput,
  EventBus,
  FeatureFlags,
  HomeFeedResult,
  I18nInstance,
  InputManager,
  MediaEpisode,
  MediaItem,
  PlaybackEngine,
  PlaybackInfoResult,
  PluginRegistry,
  ProfileRecord,
  ReactiveStore,
  SyncPlayBackendLike,
  TelemetryPipeline,
  createAdBreakManager,
  createAudioQueue,
  createCastController,
  createDownloadManager,
  createDrmController,
  createErrorManager,
  createSyncPlayController,
} from 'shared-browser-client-components';
import type {
  ComposerState,
  LibraryRecord,
  LiveTvSlice,
  TargetConfig,
  TargetPackagingConfig,
} from './appStateTypes.ts';

export type {
  ComposerState,
  LibraryRecord,
  LiveTvSlice,
  TargetConfig,
  TargetPackagingConfig,
};

export interface ComposedBackendAdapter {
  id: string;
  label?: string;
  flavor?: string;
  capabilities: Readonly<BackendCapabilities>;
  auth: {
    getSession(): { activeProfileId?: string | null; authenticated?: boolean; user?: unknown; [key: string]: unknown };
    signInWithPassword(creds: { username?: string; email?: string; password?: string }): Promise<{ authenticated: boolean; user?: unknown; accessToken?: string | null }>;
    initiateQuickConnect?(): Promise<{ code: string; secret: string }>;
    pollQuickConnect?(secret?: string): Promise<{ authenticated: boolean; user?: unknown; accessToken?: string | null }>;
    signOut(): Promise<unknown>;
  };
  profiles: {
    list(): Promise<ProfileRecord[]>;
    select(profileId: string): Promise<unknown>;
    upsert(profile: ProfileRecord): Promise<ProfileRecord>;
    remove(profileId: string): Promise<unknown>;
  };
  catalog: {
    getLibraries(): Promise<LibraryRecord[]>;
    getHomeFeed(): Promise<HomeFeedResult>;
    getItemDetails(itemId: string): Promise<MediaItem>;
    search(query: string): Promise<MediaItem[]>;
  };
  userData: {
    getWatchlist(): Promise<MediaItem[]>;
    toggleWatchlist(itemId: string, add?: boolean): Promise<unknown>;
    clearWatchHistory(): Promise<unknown>;
  };
  playback: {
    resolvePlaybackInfo(itemId: string, opts?: { lowMemoryMode?: boolean }): Promise<PlaybackInfoResult & { drm?: DrmConfigInput | null }>;
    reportProgress(args: { itemId: string; positionSec: number; state?: string; sessionToken?: string; playSessionId?: string | null }): Promise<unknown>;
    stopPlayback?(args: { itemId: string; positionSec: number; sessionToken?: string; playSessionId?: string | null }): Promise<unknown>;
  };
  liveTv: {
    getChannels(): Promise<LiveTvSlice['channels']>;
    getGuide(): Promise<LiveTvSlice['programs']>;
    listTimers(): Promise<LiveTvSlice['timers']>;
    scheduleTimer(args: { programId?: string; channelId?: string; name?: string }): Promise<{ id?: string; [key: string]: unknown }>;
    cancelTimer(timerId: string): Promise<unknown>;
  };
  syncPlay: SyncPlayBackendLike['syncPlay'];
  sessions: CastBackendLike['sessions'];
  downloads: DownloadBackendLike['downloads'];
  admin: {
    getServerInfo(): Promise<Record<string, unknown>>;
    triggerLibraryRefresh(): Promise<unknown>;
  };
}

export interface MediaServicesBundle {
  store: ReactiveStore<ComposerState>;
  featureFlags: FeatureFlags;
  i18n: I18nInstance;
  telemetry: TelemetryPipeline;
  announcer: AccessibilityAnnouncer;
  errorManager: ReturnType<typeof createErrorManager>;
  drm: ReturnType<typeof createDrmController>;
  adBreakManager: ReturnType<typeof createAdBreakManager>;
  playback: PlaybackEngine;
  audioQueue: ReturnType<typeof createAudioQueue>;
  syncPlay: ReturnType<typeof createSyncPlayController>;
  downloads: ReturnType<typeof createDownloadManager>;
  cast: ReturnType<typeof createCastController>;
}

export interface ComposerApp extends MediaServicesBundle {
  targetConfig: TargetConfig;
  backend: ComposedBackendAdapter;
  runtimeSnapshot: Record<string, unknown>;
  deviceContext: DeviceContext;
  eventBus: EventBus;
  pluginRegistry: PluginRegistry;
  inputManager: InputManager;
  router: ClientRouter;
  boot(): Promise<{ stop(): void }>;
  hydrateFromBackend(): Promise<void>;
  resolveAsset(assetPath: string): string;
  getBootStages(): Array<Record<string, unknown>>;
  getLastPlaybackInfo(): (PlaybackInfoResult & { drm?: DrmConfigInput | null }) | null;
  openItemDetails(itemId: string): Promise<unknown>;
  playItem(itemId: string, opts?: { upNextItem?: Record<string, unknown> | null }): Promise<unknown>;
  playEpisode(item: { id?: string; episodes?: MediaEpisode[] } | null | undefined, episode: MediaEpisode | null | undefined): Promise<unknown>;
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

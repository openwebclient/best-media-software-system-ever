import type {
  BackendCapabilities,
  HomeFeedResult,
  MediaEpisode,
  MediaItem,
  PlaybackInfoResult,
  ProfileRecord,
} from '@openwebclient/data-types';
import type { JellyfinAdminAndMetadataApi, JellyfinSocketClient, WebSocketLike } from '@openwebclient/backend-jellyfin';
import type { EventBus } from '@openwebclient/core/types';
import type { ClientState } from '@openwebclient/core/store/index';
import type { CastBackendLike, DownloadBackendLike } from '@openwebclient/media-core';
import type { SyncPlayBackendLike } from '@openwebclient/media-syncplay/syncPlayController';
import type { DeviceContext, VideoCapabilityProfile } from '@openwebclient/platform/types';

/** OEM packaging descriptor for packaged Smart TV targets (Tizen `.wgt` / webOS `.ipk`). */
export interface TargetPackagingConfig {
  format?: 'wgt' | 'ipk' | string; packageId?: string; tizenVersion?: string; appId?: string; vendor?: string;
}

/** Build-time and runtime configuration profile for a composed media deployment target. */
export interface TargetConfig {
  targetId: string; displayName: string; authMode?: string; featureFlags?: Record<string, unknown>;
  deviceOverrides?: Partial<DeviceContext> & {
    videoCapabilityProfile?: Partial<VideoCapabilityProfile>; playbackProfile?: Partial<VideoCapabilityProfile>;
  };
  packaging?: TargetPackagingConfig;
}

/** Media library collection entry exposed by the active backend adapter. */
export interface LibraryRecord { id: string; name: string; kind: string; }

/** Live TV EPG channels, program guide entries, and scheduled DVR timers slice. */
export interface LiveTvSlice {
  channels: Array<{ id: string; title: string; [key: string]: unknown }>;
  programs: Array<{ id: string; channelId: string; title: string; [key: string]: unknown }>;
  timers: Array<{ id: string; name?: string; status?: string; [key: string]: unknown }>;
}

/** Root reactive application state extending shared client state with composer slices. */
export interface ComposerState extends ClientState {
  libraries: LibraryRecord[]; liveTv: LiveTvSlice; adminInfo: Record<string, unknown> | null;
  maturityUnlocked: boolean; privacy: { doNotSell: boolean }; selectedPlanId: string;
  catalog: ClientState['catalog'] & { continueWatching?: MediaItem[]; nextUp?: MediaItem[] };
}

/** Unified backend dependency-injection contract bridging auth, catalog, playback, Live TV, and admin APIs. */
export interface ComposedBackendAdapter {
  id: string; label?: string; flavor?: string; capabilities: Readonly<BackendCapabilities>;
  auth: {
    getSession(): { activeProfileId?: string | null; authenticated?: boolean; user?: unknown; [key: string]: unknown };
    signInWithPassword(creds: { username?: string; email?: string; password?: string }): Promise<{ authenticated: boolean; user?: unknown; accessToken?: string | null | undefined }>;
    initiateQuickConnect?(): Promise<{ code: string; secret: string }>;
    pollQuickConnect?(secret?: string): Promise<{ authenticated: boolean; user?: unknown; accessToken?: string | null | undefined }>;
    signOut(): Promise<unknown>;
  };
  profiles: {
    list(): Promise<ProfileRecord[]>; select(profileId: string): Promise<unknown>;
    upsert(profile: ProfileRecord): Promise<ProfileRecord>; remove(profileId: string): Promise<unknown>;
  };
  catalog: {
    getLibraries(): Promise<LibraryRecord[]>; getHomeFeed(): Promise<HomeFeedResult>;
    browse?(opts?: { libraryId?: string; genre?: string; sort?: string; page?: number; pageSize?: number }): Promise<{ items: MediaItem[]; total: number }>;
    getItemDetails(itemId: string): Promise<MediaItem | null>; getSeasons?(seriesId: string): Promise<unknown[]>;
    getEpisodes?(seriesId: string, seasonId?: string): Promise<Array<MediaItem | MediaEpisode>>; search(query: string): Promise<MediaItem[]>;
  };
  userData: {
    getWatchlist(): Promise<MediaItem[]>; toggleWatchlist(itemId: string, add?: boolean): Promise<unknown>; clearWatchHistory(): Promise<unknown>;
  };
  playback: {
    resolvePlaybackInfo(
      itemId: string,
      opts?: { lowMemoryMode?: boolean; subtitleStreamIndex?: number; audioStreamIndex?: number; startTimeSec?: number },
    ): Promise<PlaybackInfoResult>;
    reportProgress(args: { itemId: string; positionSec: number; state?: string; sessionToken?: string; playSessionId?: string | null }): Promise<unknown>;
    stopPlayback?(args: { itemId: string; positionSec: number; sessionToken?: string; playSessionId?: string | null }): Promise<unknown>;
  };
  liveTv: {
    getChannels(): Promise<LiveTvSlice['channels']>; getGuide(): Promise<unknown[]>; listTimers(): Promise<unknown[]>;
    scheduleTimer(args: { programId?: string; channelId?: string; name?: string }): Promise<{ id?: string; [key: string]: unknown }>;
    cancelTimer?(timerId: string): Promise<unknown>;
  };
  syncPlay: SyncPlayBackendLike['syncPlay']; sessions: CastBackendLike['sessions']; downloads: DownloadBackendLike['downloads'];
  admin: { getServerInfo(): Promise<Record<string, unknown>>; triggerLibraryRefresh(): Promise<unknown> };
  adminExtended?: JellyfinAdminAndMetadataApi['adminExtended']; metadata?: JellyfinAdminAndMetadataApi['metadata'];
  wizard?: JellyfinAdminAndMetadataApi['wizard'];
  connectSocket?(opts?: { eventBus?: EventBus | null; webSocketFactory?: (url: string) => WebSocketLike; accessToken?: string }): JellyfinSocketClient;
}

import type {
  BackendCapabilities,
  CastBackendLike,
  DownloadBackendLike,
  DrmConfigInput,
  HomeFeedResult,
  MediaItem,
  PlaybackInfoResult,
  ProfileRecord,
  SyncPlayBackendLike,
} from 'shared-browser-client-components';
import type { LibraryRecord, LiveTvSlice } from './appStateTypes.ts';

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

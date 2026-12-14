import type {
  ClientState,
  DeviceContext,
  MediaItem,
  VideoCapabilityProfile,
} from 'shared-browser-client-components';

export interface TargetPackagingConfig {
  format?: 'wgt' | 'ipk' | string;
  packageId?: string;
  tizenVersion?: string;
  appId?: string;
  vendor?: string;
}

export interface TargetConfig {
  targetId: string;
  displayName: string;
  authMode?: string;
  featureFlags?: Record<string, unknown>;
  deviceOverrides?: Partial<DeviceContext> & {
    videoCapabilityProfile?: Partial<VideoCapabilityProfile>;
    playbackProfile?: Partial<VideoCapabilityProfile>;
  };
  packaging?: TargetPackagingConfig;
}

export interface LibraryRecord {
  id: string;
  name: string;
  kind: string;
}

export interface LiveTvSlice {
  channels: Array<{ id: string; title: string; [key: string]: unknown }>;
  programs: Array<{ id: string; channelId: string; title: string; [key: string]: unknown }>;
  timers: Array<{ id: string; name?: string; status?: string; [key: string]: unknown }>;
}

export interface ComposerState extends ClientState {
  libraries: LibraryRecord[];
  liveTv: LiveTvSlice;
  adminInfo: Record<string, unknown> | null;
  maturityUnlocked: boolean;
  privacy: { doNotSell: boolean };
  selectedPlanId: string;
  catalog: ClientState['catalog'] & {
    continueWatching?: MediaItem[];
    nextUp?: MediaItem[];
  };
}

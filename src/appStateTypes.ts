import type {
  ClientState,
  DeviceContext,
  MediaItem,
  VideoCapabilityProfile,
} from 'shared-browser-client-components';

/** OEM packaging descriptor for packaged Smart TV targets (Tizen `.wgt` / webOS `.ipk`). */
export interface TargetPackagingConfig {
  format?: 'wgt' | 'ipk' | string;
  packageId?: string;
  tizenVersion?: string;
  appId?: string;
  vendor?: string;
}

/** Build-time and runtime configuration profile for a composed media deployment target. */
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

/** Media library collection entry exposed by the active backend adapter. */
export interface LibraryRecord {
  id: string;
  name: string;
  kind: string;
}

/** Live TV EPG channels, program guide entries, and scheduled DVR timers slice. */
export interface LiveTvSlice {
  channels: Array<{ id: string; title: string; [key: string]: unknown }>;
  programs: Array<{ id: string; channelId: string; title: string; [key: string]: unknown }>;
  timers: Array<{ id: string; name?: string; status?: string; [key: string]: unknown }>;
}

/** Root reactive application state extending shared client state with composer slices. */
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

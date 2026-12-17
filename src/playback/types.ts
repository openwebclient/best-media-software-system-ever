/** Single styled ASS/SSA or WebVTT cue evaluated for a specific playback timestamp. */
export interface ActiveSubtitleCue {
  readonly startSec: number;
  readonly endSec: number;
  readonly style: string;
  readonly alignment: number;
  readonly text: string;
}

/** Evaluated dual-subtitle frame at 60fps for primary + optional secondary tracks. */
export interface ActiveSubtitleFrame {
  readonly timeSec: number;
  readonly offsetMs: number;
  readonly engineMode: 'jassub-wasm' | 'ass-fallback';
  readonly primary: readonly ActiveSubtitleCue[];
  readonly secondary: readonly ActiveSubtitleCue[];
}

/** Minimal JASSUB (libass WASM) runtime handle for browser worker injection. */
export interface JassubInstanceLike {
  timeOffset?: number;
  setTrack(assContent: string): void;
  setTrackByUrl?(url: string): void;
  freeTrack?(): void;
  destroy(): void;
}

/** Constructor signature matching the official JASSUB WASM worker bundle. */
export type JassubConstructorLike = new (options: {
  video?: unknown;
  canvas?: unknown;
  subContent?: string;
  subUrl?: string;
  workerUrl: string;
  wasmUrl: string;
  fonts?: readonly string[];
  fallbackFont?: string;
  timeOffset?: number;
}) => JassubInstanceLike;

/** Configuration contract for `createJassubSubtitleEngine`. */
export interface JassubSubtitleEngineOptions {
  readonly video?: unknown;
  readonly canvas?: unknown;
  readonly workerUrl?: string;
  readonly wasmUrl?: string;
  readonly fallbackFontUrl?: string;
  readonly fontAttachmentUrls?: readonly string[];
  readonly initialOffsetMs?: number;
  readonly jassubConstructor?: JassubConstructorLike | null;
}

/** Dual-subtitle WASM JASSUB (libass) & styled ASS/SSA fallback engine interface. */
export interface JassubSubtitleEngine {
  readonly engineMode: 'jassub-wasm' | 'ass-fallback';
  getResolvedFonts(): readonly string[];
  getSyncOffsetMs(): number;
  setSyncOffsetMs(offsetMs: number): number;
  setPrimarySubtitleTrack(assOrVttContent: string, trackLabel?: string): void;
  setSecondarySubtitleTrack(assOrVttContent: string | null, trackLabel?: string): void;
  getTrackLabels(): { primary: string | null; secondary: string | null };
  getActiveCuesAt(timeSec: number): ActiveSubtitleFrame;
  destroy(): void;
}

/** Persisted per-series audio, subtitle, offset, and playback-speed preferences. */
export interface SeriesPlaybackPreference {
  readonly seriesId: string;
  readonly audioLanguage?: string;
  readonly subtitleLanguage?: string;
  readonly secondarySubtitleLanguage?: string | null;
  readonly subtitleOffsetMs?: number;
  readonly playbackRate?: number;
  readonly updatedAt: string;
}

/** Minimal synchronous storage adapter compatible with `localStorage` or in-memory test stores. */
export interface PreferenceStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Injectable HTTP fetch adapter used for syncing preferences to Jellyfin `/DisplayPreferences`. */
export type PreferenceFetchLike = (
  url: string, init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** Jellyfin 10.10 server coordinates for bi-directional `/DisplayPreferences` preference sync. */
export interface JellyfinPreferenceSyncOptions {
  readonly serverUrl: string;
  readonly userId: string;
  readonly accessToken: string;
  readonly clientName?: string;
  readonly displayPreferencesId?: string;
  readonly fetchImpl?: PreferenceFetchLike;
}

/** Options configuring local + optional remote Jellyfin per-series preference persistence. */
export interface SeriesPreferencesStoreOptions {
  readonly storage?: PreferenceStorageLike | null;
  readonly storageKey?: string;
  readonly jellyfinSync?: JellyfinPreferenceSyncOptions | null;
}

/** Per-series audio, subtitle, offset, and speed preference store with Jellyfin server sync. */
export interface SeriesPreferencesStore {
  getPreference(seriesId: string): SeriesPlaybackPreference | null;
  listPreferences(): readonly SeriesPlaybackPreference[];
  savePreference(seriesId: string, patch: Partial<Omit<SeriesPlaybackPreference, 'seriesId' | 'updatedAt'>>): Promise<SeriesPlaybackPreference>;
  hydrateFromJellyfin(): Promise<number>;
}

/** Jellyfin 10.10+ tiled JPEG Trickplay metadata describing sprite sheets for instant hover scrubbing. */
export interface TrickplayManifest {
  readonly serverUrl: string;
  readonly itemId: string;
  readonly width: number;
  readonly height: number;
  readonly tileWidth: number;
  readonly tileHeight: number;
  readonly thumbnailCount: number;
  readonly intervalMs: number;
  readonly mediaSourceId?: string;
}

/** Resolved sprite sheet URL and exact pixel offsets for rendering a Trickplay hover tile. */
export interface TrickplayTileFrame {
  readonly spriteUrl: string;
  readonly sheetIndex: number;
  readonly tileIndex: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly width: number;
  readonly height: number;
  readonly backgroundPosition: string;
  readonly backgroundSize: string;
  readonly clampedTimeSec: number;
}

/** Normalized MediaSegment entry (Jellyfin `/MediaSegments/{itemId}` Intro/Outro/Recap/Credits). */
export interface MediaSegmentRecord {
  readonly id: string;
  readonly type: 'Intro' | 'Outro' | 'Recap' | 'Commercial' | 'Preview' | 'Unknown';
  readonly startSec: number;
  readonly endSec: number;
}

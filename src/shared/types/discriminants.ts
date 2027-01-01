/** Canonical media library kind discriminants used across catalog, library, and Live TV views. */
export const LIBRARY_KIND = Object.freeze({
  MOVIES: 'movies',
  TV_SHOWS: 'tvshows',
  MUSIC: 'music',
  LIVE_TV: 'livetv',
  MIXED: 'mixed',
} as const);

/** Derived union of canonical media library kinds. */
export type LibraryKind = (typeof LIBRARY_KIND)[keyof typeof LIBRARY_KIND];

const LIBRARY_KIND_SET: ReadonlySet<string> = new Set(Object.values(LIBRARY_KIND));

/** Runtime type guard for `LibraryKind`. */
export const isLibraryKind = (value: unknown): value is LibraryKind =>
  typeof value === 'string' && LIBRARY_KIND_SET.has(value);

/** Canonical built-in library identifier discriminants. */
export const WELL_KNOWN_LIBRARY_ID = Object.freeze({
  ALL: 'all',
  MOVIES: 'lib-movies',
  SHOWS: 'lib-shows',
  MUSIC: 'lib-music',
  LIVE_TV: 'lib-livetv',
} as const);

/** Derived union of built-in library identifiers. */
export type WellKnownLibraryId = (typeof WELL_KNOWN_LIBRARY_ID)[keyof typeof WELL_KNOWN_LIBRARY_ID];

const WELL_KNOWN_LIBRARY_ID_SET: ReadonlySet<string> = new Set(Object.values(WELL_KNOWN_LIBRARY_ID));

/** Runtime type guard for `WellKnownLibraryId`. */
export const isWellKnownLibraryId = (value: unknown): value is WellKnownLibraryId =>
  typeof value === 'string' && WELL_KNOWN_LIBRARY_ID_SET.has(value);

/** Returns `true` when a library record represents the Live TV channel collection. */
export const isLiveTvLibrary = (lib: { readonly id?: string; readonly kind?: string }): boolean =>
  lib.id === WELL_KNOWN_LIBRARY_ID.LIVE_TV || lib.kind === LIBRARY_KIND.LIVE_TV;

/** Runtime UI presentation mode discriminants (`web` vs `tv`). */
export const UI_MODE = Object.freeze({
  WEB: 'web',
  TV: 'tv',
} as const);

/** Derived union of runtime UI presentation modes. */
export type UiMode = (typeof UI_MODE)[keyof typeof UI_MODE];

const UI_MODE_SET: ReadonlySet<string> = new Set(Object.values(UI_MODE));

/** Runtime type guard for `UiMode`. */
export const isUiMode = (value: unknown): value is UiMode =>
  typeof value === 'string' && UI_MODE_SET.has(value);

/** Device form-factor discriminants used by the display matrix adapter. */
export const DISPLAY_FORM_FACTOR = Object.freeze({
  TV: 'tv',
  DESKTOP: 'desktop',
  TABLET: 'tablet',
  MOBILE: 'mobile',
} as const);

/** Derived union of display matrix form factors. */
export type DisplayFormFactor = (typeof DISPLAY_FORM_FACTOR)[keyof typeof DISPLAY_FORM_FACTOR];

const DISPLAY_FORM_FACTOR_SET: ReadonlySet<string> = new Set(Object.values(DISPLAY_FORM_FACTOR));

/** Runtime type guard for `DisplayFormFactor`. */
export const isDisplayFormFactor = (value: unknown): value is DisplayFormFactor =>
  typeof value === 'string' && DISPLAY_FORM_FACTOR_SET.has(value);

/** Canonical catalog filter scope discriminants used in browse and library filtering. */
export const CATALOG_FILTER_SCOPE = Object.freeze({
  ALL: 'all',
} as const);

/** Derived union of canonical catalog filter scopes. */
export type CatalogFilterScope = (typeof CATALOG_FILTER_SCOPE)[keyof typeof CATALOG_FILTER_SCOPE];

const CATALOG_FILTER_SCOPE_SET: ReadonlySet<string> = new Set(Object.values(CATALOG_FILTER_SCOPE));

/** Runtime type guard for `CatalogFilterScope`. */
export const isCatalogFilterScope = (value: unknown): value is CatalogFilterScope =>
  typeof value === 'string' && CATALOG_FILTER_SCOPE_SET.has(value);

/** Canonical media playback lifecycle status discriminants. */
export const PLAYBACK_STATUS = Object.freeze({
  IDLE: 'idle',
  LOADING: 'loading',
  PLAYING: 'playing',
  PAUSED: 'paused',
  ENDED: 'ended',
  ERROR: 'error',
} as const);

/** Derived union of canonical media playback statuses. */
export type PlaybackStatus = (typeof PLAYBACK_STATUS)[keyof typeof PLAYBACK_STATUS];

const PLAYBACK_STATUS_SET: ReadonlySet<string> = new Set(Object.values(PLAYBACK_STATUS));

/** Runtime type guard for `PlaybackStatus`. */
export const isPlaybackStatus = (value: unknown): value is PlaybackStatus =>
  typeof value === 'string' && PLAYBACK_STATUS_SET.has(value);

/** Canonical view and overlay navigation action discriminants. */
export const NAV_ACTION = Object.freeze({
  BACK: 'back',
} as const);

/** Derived union of canonical view navigation actions. */
export type NavAction = (typeof NAV_ACTION)[keyof typeof NAV_ACTION];

const NAV_ACTION_SET: ReadonlySet<string> = new Set(Object.values(NAV_ACTION));

/** Runtime type guard for `NavAction`. */
export const isNavAction = (value: unknown): value is NavAction =>
  typeof value === 'string' && NAV_ACTION_SET.has(value);

/** Canonical backend adapter flavor discriminants (`jellyfin` vs `ott`). */
export const BACKEND_FLAVOR = Object.freeze({
  JELLYFIN: 'jellyfin',
  OTT: 'ott',
} as const);

/** Derived union of canonical backend adapter flavors. */
export type BackendFlavor = (typeof BACKEND_FLAVOR)[keyof typeof BACKEND_FLAVOR];

const BACKEND_FLAVOR_SET: ReadonlySet<string> = new Set(Object.values(BACKEND_FLAVOR));

/** Runtime type guard for `BackendFlavor`. */
export const isBackendFlavor = (value: unknown): value is BackendFlavor =>
  typeof value === 'string' && BACKEND_FLAVOR_SET.has(value);

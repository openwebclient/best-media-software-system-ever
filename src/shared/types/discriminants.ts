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

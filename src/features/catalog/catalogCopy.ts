/** Function signature for optional i18n translators resolving catalog copy keys. */
export type CatalogCopyTranslator = (key: CatalogLabelKey) => string | undefined;

/** Canonical i18n keys for catalog library names, breadcrumbs, and details fallbacks. */
export const CATALOG_LABEL_KEY = Object.freeze({
  LIB_MOVIES: 'catalog.library.movies',
  LIB_SHOWS: 'catalog.library.shows',
  LIB_MUSIC: 'catalog.library.music',
  LIB_LIVE_TV: 'catalog.library.liveTv',
  LIB_FEATURED: 'catalog.library.featured',
  BREADCRUMB_HOME: 'catalog.breadcrumb.home',
  BREADCRUMB_LIBRARIES: 'catalog.breadcrumb.libraries',
  BREADCRUMB_BROWSE: 'catalog.breadcrumb.browse',
  DETAILS_FALLBACK_TITLE: 'catalog.details.fallbackTitle',
  LIVE_NOW: 'catalog.live.now',
  LIVE_UP_NEXT: 'catalog.live.upNext',
});

/** Union of all valid catalog UI copy keys. */
export type CatalogLabelKey = (typeof CATALOG_LABEL_KEY)[keyof typeof CATALOG_LABEL_KEY];

const CATALOG_LABEL_KEY_SET = new Set<string>(Object.values(CATALOG_LABEL_KEY));

/** Runtime type guard validating whether an unknown value is a `CatalogLabelKey`. */
export const isCatalogLabelKey = (value: unknown): value is CatalogLabelKey =>
  typeof value === 'string' && CATALOG_LABEL_KEY_SET.has(value);

/** Default English copy catalog for catalog breadcrumbs, library labels, and live schedule fallbacks. */
export const DEFAULT_CATALOG_LABELS: Readonly<Record<CatalogLabelKey, string>> = Object.freeze({
  [CATALOG_LABEL_KEY.LIB_MOVIES]: 'Movies',
  [CATALOG_LABEL_KEY.LIB_SHOWS]: 'TV Shows',
  [CATALOG_LABEL_KEY.LIB_MUSIC]: 'Music',
  [CATALOG_LABEL_KEY.LIB_LIVE_TV]: 'Live TV',
  [CATALOG_LABEL_KEY.LIB_FEATURED]: 'Featured & Simulcasts',
  [CATALOG_LABEL_KEY.BREADCRUMB_HOME]: 'Home',
  [CATALOG_LABEL_KEY.BREADCRUMB_LIBRARIES]: 'Libraries',
  [CATALOG_LABEL_KEY.BREADCRUMB_BROWSE]: 'Browse',
  [CATALOG_LABEL_KEY.DETAILS_FALLBACK_TITLE]: 'Details',
  [CATALOG_LABEL_KEY.LIVE_NOW]: 'LIVE NOW',
  [CATALOG_LABEL_KEY.LIVE_UP_NEXT]: 'UP NEXT',
});

/** Resolves a catalog copy key via an optional translator, falling back to English defaults. */
export const resolveCatalogLabel = (key: CatalogLabelKey, t?: CatalogCopyTranslator): string =>
  t?.(key) ?? DEFAULT_CATALOG_LABELS[key];

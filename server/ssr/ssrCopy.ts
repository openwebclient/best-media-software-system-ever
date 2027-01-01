/** Function signature for optional i18n translators resolving SSR copy keys. */
export type SsrCopyTranslator = (key: SsrLabelKey) => string | undefined;

/** Canonical i18n keys for server-side rendered HTML headings, links, and error pages. */
export const SSR_LABEL_KEY = Object.freeze({
  ACTION_DETAILS: 'ssr.action.details',
  ACTION_PLAY: 'ssr.action.play',
  NOT_FOUND: 'ssr.error.notFound',
  PAGE_NOT_FOUND: 'ssr.error.pageNotFound',
  CATALOG_FALLBACK: 'ssr.section.catalog',
  DEFAULT_SITE_NAME: 'ssr.site.defaultName',
  ROUTE_HOME: 'ssr.route.home',
  ROUTE_BROWSE: 'ssr.route.browse',
  ROUTE_LIBRARIES: 'ssr.route.libraries',
  ROUTE_CALENDAR: 'ssr.route.calendar',
  ROUTE_PLANS: 'ssr.route.plans',
  ROUTE_COMICS: 'ssr.route.comics',
  ROUTE_SEARCH: 'ssr.route.search',
  ROUTE_WATCHLIST: 'ssr.route.watchlist',
  ROUTE_LIVE_TV: 'ssr.route.liveTv',
  ROUTE_MUSIC: 'ssr.route.music',
  ROUTE_PHOTOS: 'ssr.route.photos',
  ROUTE_SETTINGS: 'ssr.route.settings',
});

/** Union of all valid SSR UI copy keys. */
export type SsrLabelKey = (typeof SSR_LABEL_KEY)[keyof typeof SSR_LABEL_KEY];

const SSR_LABEL_KEY_SET = new Set<string>(Object.values(SSR_LABEL_KEY));

/** Runtime type guard validating whether an unknown value is an `SsrLabelKey`. */
export const isSsrLabelKey = (value: unknown): value is SsrLabelKey =>
  typeof value === 'string' && SSR_LABEL_KEY_SET.has(value);

/** Default English copy catalog for SSR shell headings, links, and 404 responses. */
export const DEFAULT_SSR_LABELS: Readonly<Record<SsrLabelKey, string>> = Object.freeze({
  [SSR_LABEL_KEY.ACTION_DETAILS]: 'Details',
  [SSR_LABEL_KEY.ACTION_PLAY]: 'Play',
  [SSR_LABEL_KEY.NOT_FOUND]: 'Not Found',
  [SSR_LABEL_KEY.PAGE_NOT_FOUND]: 'Page Not Found',
  [SSR_LABEL_KEY.CATALOG_FALLBACK]: 'Catalog',
  [SSR_LABEL_KEY.DEFAULT_SITE_NAME]: 'OpenClient Media',
  [SSR_LABEL_KEY.ROUTE_HOME]: 'Home',
  [SSR_LABEL_KEY.ROUTE_BROWSE]: 'Browse Catalog',
  [SSR_LABEL_KEY.ROUTE_LIBRARIES]: 'Libraries',
  [SSR_LABEL_KEY.ROUTE_CALENDAR]: 'Release Calendar',
  [SSR_LABEL_KEY.ROUTE_PLANS]: 'Membership Plans',
  [SSR_LABEL_KEY.ROUTE_COMICS]: 'Comics & Manga',
  [SSR_LABEL_KEY.ROUTE_SEARCH]: 'Search',
  [SSR_LABEL_KEY.ROUTE_WATCHLIST]: 'Watchlist',
  [SSR_LABEL_KEY.ROUTE_LIVE_TV]: 'Live TV',
  [SSR_LABEL_KEY.ROUTE_MUSIC]: 'Music',
  [SSR_LABEL_KEY.ROUTE_PHOTOS]: 'Photos',
  [SSR_LABEL_KEY.ROUTE_SETTINGS]: 'Settings',
});

/** Resolves an SSR copy key via an optional translator, falling back to English defaults. */
export const resolveSsrLabel = (key: SsrLabelKey, t?: SsrCopyTranslator): string =>
  t?.(key) ?? DEFAULT_SSR_LABELS[key];

import type { BackendCapabilities, I18nInstance, RouteDefinition, SideNavItem } from 'shared-browser-client-components';

const DIRECT_VIEWS = [
  'libraries', 'browse', 'source', 'end-slate', 'search', 'calendar', 'lists', 'watchlist', 'history',
  'live-tv', 'syncplay', 'music', 'books', 'photos', 'downloads', 'cast', 'profiles', 'profile-customize',
  'servers', 'plans', 'settings', 'admin', 'wizard', 'auth', 'soft-register', 'tos', 'force-update',
  'session-expired', 'onboarding', 'error',
] as const;

/** Canonical route table mapping URL patterns to zero-framework view renderer identifiers. */
export const APP_ROUTES: ReadonlyArray<RouteDefinition> = Object.freeze([
  { path: '/', view: 'home' },
  { path: '/items/:id', view: 'details' },
  { path: '/watch/:id', view: 'player' },
  { path: '/community/:id', view: 'community' },
  { path: '/live-countdown/:id', view: 'live-countdown' },
  { path: '/metadata/:id', view: 'metadata' },
  { path: '/migrate', view: 'migration' },
  ...DIRECT_VIEWS.map((view) => ({ path: `/${view}`, view })),
  { path: '*', view: 'error' },
]);

/**
 * Builds the capability-driven primary navigation rail based on the
 * injected `MediaBackendContract.capabilities` and active `i18n` locale.
 */
export function buildNavItems(
  caps: Readonly<BackendCapabilities>,
  i18n: Pick<I18nInstance, 't'>,
): SideNavItem[] {
  const entries: ReadonlyArray<readonly [boolean, string, string]> = [
    [true, '/', i18n.t('nav.home')],
    [caps.multiLibrary, '/libraries', i18n.t('nav.libraries')],
    [true, '/browse', i18n.t('nav.browse')],
    [true, '/books', 'Comics & Manga'],
    [true, '/source', 'Open Media'],
    [true, '/servers', 'Connect Server'],
    [caps.liveTvEpg, '/live-tv', i18n.t('nav.liveTv')],
    [true, '/search', i18n.t('nav.search')],
    [true, '/watchlist', i18n.t('nav.watchlist')],
    [caps.syncPlay, '/syncplay', i18n.t('nav.syncplay')],
    [caps.offlineDownloads, '/downloads', i18n.t('nav.downloads')],
    [caps.remoteCast, '/cast', i18n.t('nav.cast')],
    [caps.multiProfile, '/profiles', i18n.t('nav.profiles')],
    [true, '/auth', 'Sign In'],
    [!caps.serverAdmin, '/plans', i18n.t('nav.plans')],
    [true, '/settings', i18n.t('nav.settings')],
    [caps.serverAdmin, '/admin', i18n.t('nav.admin')],
  ];

  return entries.filter(([enabled]) => enabled).map(([, path, label]) => ({ path, label }));
}

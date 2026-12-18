import type { BackendCapabilities, I18nInstance, RouteDefinition, SideNavItem } from 'shared-browser-client-components';

export const APP_ROUTES: ReadonlyArray<RouteDefinition> = Object.freeze([
  { path: '/', view: 'home' },
  { path: '/libraries', view: 'libraries' },
  { path: '/browse', view: 'browse' },
  { path: '/source', view: 'source' },
  { path: '/items/:id', view: 'details' },
  { path: '/watch/:id', view: 'player' },
  { path: '/end-slate', view: 'end-slate' },
  { path: '/search', view: 'search' },
  { path: '/calendar', view: 'calendar' },
  { path: '/lists', view: 'lists' },
  { path: '/community/:id', view: 'community' },
  { path: '/watchlist', view: 'watchlist' },
  { path: '/history', view: 'history' },
  { path: '/live-tv', view: 'live-tv' },
  { path: '/live-countdown/:id', view: 'live-countdown' },
  { path: '/syncplay', view: 'syncplay' },
  { path: '/music', view: 'music' },
  { path: '/books', view: 'books' },
  { path: '/photos', view: 'photos' },
  { path: '/downloads', view: 'downloads' },
  { path: '/cast', view: 'cast' },
  { path: '/profiles', view: 'profiles' },
  { path: '/profile-customize', view: 'profile-customize' },
  { path: '/servers', view: 'servers' },
  { path: '/metadata/:id', view: 'metadata' },
  { path: '/plans', view: 'plans' },
  { path: '/settings', view: 'settings' },
  { path: '/admin', view: 'admin' },
  { path: '/wizard', view: 'wizard' },
  { path: '/auth', view: 'auth' },
  { path: '/migrate', view: 'migration' },
  { path: '/soft-register', view: 'soft-register' },
  { path: '/tos', view: 'tos' },
  { path: '/force-update', view: 'force-update' },
  { path: '/session-expired', view: 'session-expired' },
  { path: '/onboarding', view: 'onboarding' },
  { path: '/error', view: 'error' },
  { path: '*', view: 'error' },
]);

/**
 * Builds the capability-driven primary navigation rail based on the
 * injected `MediaBackendContract.capabilities` and active `i18n` locale.
 */
export function buildNavItems(
  capabilities: Readonly<BackendCapabilities>,
  i18n: Pick<I18nInstance, 't'>,
): SideNavItem[] {
  return [
    { path: '/', label: i18n.t('nav.home') },
    ...(capabilities.multiLibrary ? [{ path: '/libraries', label: i18n.t('nav.libraries') }] : []),
    { path: '/browse', label: i18n.t('nav.browse') },
    { path: '/books', label: 'Comics & Manga' },
    { path: '/source', label: 'Open Media' },
    { path: '/servers', label: 'Connect Server' },
    ...(capabilities.liveTvEpg ? [{ path: '/live-tv', label: i18n.t('nav.liveTv') }] : []),
    { path: '/search', label: i18n.t('nav.search') },
    { path: '/watchlist', label: i18n.t('nav.watchlist') },
    ...(capabilities.syncPlay ? [{ path: '/syncplay', label: i18n.t('nav.syncplay') }] : []),
    ...(capabilities.offlineDownloads ? [{ path: '/downloads', label: i18n.t('nav.downloads') }] : []),
    ...(capabilities.remoteCast ? [{ path: '/cast', label: i18n.t('nav.cast') }] : []),
    ...(capabilities.multiProfile ? [{ path: '/profiles', label: i18n.t('nav.profiles') }] : []),
    { path: '/auth', label: 'Sign In' },
    ...(!capabilities.serverAdmin ? [{ path: '/plans', label: i18n.t('nav.plans') }] : []),
    { path: '/settings', label: i18n.t('nav.settings') },
    ...(capabilities.serverAdmin ? [{ path: '/admin', label: i18n.t('nav.admin') }] : []),
  ];
}

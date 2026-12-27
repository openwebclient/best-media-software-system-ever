import type { RouteDefinition } from '@build-once-spa/client-router';

export { buildNavItems } from './navItems.ts';

/** Canonical zero-framework view identifier union mapped 1:1 to `APP_ROUTE_METADATA`. */
export type ComposerViewId =
  | 'home' | 'browse' | 'libraries' | 'library' | 'details' | 'player' | 'open-media' | 'comics'
  | 'live-tv' | 'live-countdown' | 'end-slate' | 'search' | 'calendar' | 'lists' | 'watchlist'
  | 'history' | 'community' | 'syncplay' | 'music' | 'photos' | 'downloads' | 'cast' | 'profiles'
  | 'profile-customize' | 'servers' | 'plans' | 'settings' | 'admin' | 'wizard' | 'metadata'
  | 'auth' | 'migration' | 'soft-register' | 'tos' | 'force-update' | 'session-expired'
  | 'onboarding' | 'error';

/** Metadata-only route entry binding a URL pattern to its view ID without eagerly importing view code. */
export interface ComposerRouteMeta extends RouteDefinition {
  readonly view: ComposerViewId;
}

/** Static-free route metadata table consumed by code-split browser entry bundles. */
export const APP_ROUTE_METADATA: ReadonlyArray<ComposerRouteMeta> = Object.freeze([
  { path: '/', view: 'home' },
  { path: '/browse', view: 'browse' },
  { path: '/libraries', view: 'libraries' },
  { path: '/library/:id', view: 'library' },
  { path: '/details/:id', view: 'details' },
  { path: '/player/:id', view: 'player' },
  { path: '/watch/:id', view: 'player' },
  { path: '/open-media', view: 'open-media' },
  { path: '/comics', view: 'comics' },
  { path: '/live-tv', view: 'live-tv' },
  { path: '/live-countdown/:id', view: 'live-countdown' },
  { path: '/end-slate', view: 'end-slate' },
  { path: '/search', view: 'search' },
  { path: '/calendar', view: 'calendar' },
  { path: '/lists', view: 'lists' },
  { path: '/watchlist', view: 'watchlist' },
  { path: '/history', view: 'history' },
  { path: '/community/:id', view: 'community' },
  { path: '/syncplay', view: 'syncplay' },
  { path: '/music', view: 'music' },
  { path: '/photos', view: 'photos' },
  { path: '/downloads', view: 'downloads' },
  { path: '/cast', view: 'cast' },
  { path: '/profiles', view: 'profiles' },
  { path: '/profile-customize', view: 'profile-customize' },
  { path: '/servers', view: 'servers' },
  { path: '/plans', view: 'plans' },
  { path: '/settings', view: 'settings' },
  { path: '/admin', view: 'admin' },
  { path: '/wizard', view: 'wizard' },
  { path: '/metadata/:id', view: 'metadata' },
  { path: '/auth', view: 'auth' },
  { path: '/migration', view: 'migration' },
  { path: '/soft-register', view: 'soft-register' },
  { path: '/tos', view: 'tos' },
  { path: '/force-update', view: 'force-update' },
  { path: '/session-expired', view: 'session-expired' },
  { path: '/onboarding', view: 'onboarding' },
  { path: '/error', view: 'error' },
  { path: '*', view: 'error' },
]);

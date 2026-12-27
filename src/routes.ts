import type { RouteDefinition } from '@build-once-spa/client-router';
import type { ViewRendererContext } from './views/renderers/rendererPrimitives.ts';
import {
  renderAdminView, renderAuthView, renderBrowseView, renderCalendarView, renderCastView,
  renderComicsView, renderCommunityView, renderDetailsView, renderDownloadsView, renderEndSlateView,
  renderErrorView, renderForceUpdateView, renderHistoryView, renderHomeView, renderLibrariesView,
  renderLibraryView, renderListsView, renderLiveCountdownView, renderLiveTvView, renderMetadataView,
  renderMigrationView, renderMusicView, renderOnboardingView, renderOpenMediaView, renderPhotosView,
  renderPlansView, renderPlayerView, renderProfileCustomizeView, renderProfilesView, renderSearchView,
  renderServersView, renderSessionExpiredView, renderSettingsView, renderSoftRegisterView,
  renderSyncplayView, renderTosView, renderWatchlistView, renderWizardView,
} from './views/routes/index.ts';

export { buildNavItems } from './navItems.ts';

/** Canonical zero-framework view identifier union mapped 1:1 to `APP_ROUTES`. */
export type ComposerViewId =
  | 'home' | 'browse' | 'libraries' | 'library' | 'details' | 'player' | 'open-media' | 'comics'
  | 'live-tv' | 'live-countdown' | 'end-slate' | 'search' | 'calendar' | 'lists' | 'watchlist'
  | 'history' | 'community' | 'syncplay' | 'music' | 'photos' | 'downloads' | 'cast' | 'profiles'
  | 'profile-customize' | 'servers' | 'plans' | 'settings' | 'admin' | 'wizard' | 'metadata'
  | 'auth' | 'migration' | 'soft-register' | 'tos' | 'force-update' | 'session-expired'
  | 'onboarding' | 'error';

/** Route entry binding a URL pattern directly to its view ID and zero-framework renderer function. */
export interface ComposerRouteDefinition extends RouteDefinition {
  readonly view: ComposerViewId;
  readonly render: (ctx: ViewRendererContext) => void;
}

/** Canonical route table mapping URL patterns 1:1 to zero-framework route view renderers. */
export const APP_ROUTES: ReadonlyArray<ComposerRouteDefinition> = Object.freeze([
  { path: '/', view: 'home', render: renderHomeView },
  { path: '/browse', view: 'browse', render: renderBrowseView },
  { path: '/libraries', view: 'libraries', render: renderLibrariesView },
  { path: '/library/:id', view: 'library', render: renderLibraryView },
  { path: '/details/:id', view: 'details', render: renderDetailsView },
  { path: '/player/:id', view: 'player', render: renderPlayerView },
  { path: '/watch/:id', view: 'player', render: renderPlayerView },
  { path: '/open-media', view: 'open-media', render: renderOpenMediaView },
  { path: '/comics', view: 'comics', render: renderComicsView },
  { path: '/live-tv', view: 'live-tv', render: renderLiveTvView },
  { path: '/live-countdown/:id', view: 'live-countdown', render: renderLiveCountdownView },
  { path: '/end-slate', view: 'end-slate', render: renderEndSlateView },
  { path: '/search', view: 'search', render: renderSearchView },
  { path: '/calendar', view: 'calendar', render: renderCalendarView },
  { path: '/lists', view: 'lists', render: renderListsView },
  { path: '/watchlist', view: 'watchlist', render: renderWatchlistView },
  { path: '/history', view: 'history', render: renderHistoryView },
  { path: '/community/:id', view: 'community', render: renderCommunityView },
  { path: '/syncplay', view: 'syncplay', render: renderSyncplayView },
  { path: '/music', view: 'music', render: renderMusicView },
  { path: '/photos', view: 'photos', render: renderPhotosView },
  { path: '/downloads', view: 'downloads', render: renderDownloadsView },
  { path: '/cast', view: 'cast', render: renderCastView },
  { path: '/profiles', view: 'profiles', render: renderProfilesView },
  { path: '/profile-customize', view: 'profile-customize', render: renderProfileCustomizeView },
  { path: '/servers', view: 'servers', render: renderServersView },
  { path: '/plans', view: 'plans', render: renderPlansView },
  { path: '/settings', view: 'settings', render: renderSettingsView },
  { path: '/admin', view: 'admin', render: renderAdminView },
  { path: '/wizard', view: 'wizard', render: renderWizardView },
  { path: '/metadata/:id', view: 'metadata', render: renderMetadataView },
  { path: '/auth', view: 'auth', render: renderAuthView },
  { path: '/migration', view: 'migration', render: renderMigrationView },
  { path: '/soft-register', view: 'soft-register', render: renderSoftRegisterView },
  { path: '/tos', view: 'tos', render: renderTosView },
  { path: '/force-update', view: 'force-update', render: renderForceUpdateView },
  { path: '/session-expired', view: 'session-expired', render: renderSessionExpiredView },
  { path: '/onboarding', view: 'onboarding', render: renderOnboardingView },
  { path: '/error', view: 'error', render: renderErrorView },
  { path: '*', view: 'error', render: renderErrorView },
]);

/** Registry mapping router view identifiers to their zero-framework Custom Element renderers. */
export const VIEW_RENDERERS: Readonly<Record<string, (ctx: ViewRendererContext) => void>> = Object.freeze(
  Object.fromEntries(APP_ROUTES.map((r) => [r.view, r.render])),
);

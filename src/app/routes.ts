import type { RouteDefinition } from '@build-once-spa/client-router';
import type { ViewRendererContext } from '../components/index.ts';
import { renderAdminView } from '../routes/admin/index.ts';
import { renderAuthView } from '../routes/auth/index.ts';
import { renderBrowseView } from '../routes/browse/index.ts';
import { renderCalendarView } from '../routes/calendar/index.ts';
import { renderCastView } from '../routes/cast/index.ts';
import { renderComicsView } from '../routes/comics/index.ts';
import { renderCommunityView } from '../routes/community/index.ts';
import { renderDetailsView } from '../routes/details/index.ts';
import { renderDownloadsView } from '../routes/downloads/index.ts';
import { renderEndSlateView } from '../routes/end-slate/index.ts';
import { renderErrorView } from '../routes/error/index.ts';
import { renderForceUpdateView } from '../routes/force-update/index.ts';
import { renderHistoryView } from '../routes/history/index.ts';
import { renderHomeView } from '../routes/home/index.ts';
import { renderLibrariesView } from '../routes/libraries/index.ts';
import { renderLibraryView } from '../routes/library/index.ts';
import { renderListsView } from '../routes/lists/index.ts';
import { renderLiveCountdownView } from '../routes/live-countdown/index.ts';
import { renderLiveTvView } from '../routes/live-tv/index.ts';
import { renderMetadataView } from '../routes/metadata/index.ts';
import { renderMigrationView } from '../routes/migration/index.ts';
import { renderMusicView } from '../routes/music/index.ts';
import { renderOnboardingView } from '../routes/onboarding/index.ts';
import { renderOpenMediaView } from '../routes/open-media/index.ts';
import { renderPhotosView } from '../routes/photos/index.ts';
import { renderPlansView } from '../routes/plans/index.ts';
import { renderPlayerView } from '../routes/player/index.ts';
import { renderProfileCustomizeView } from '../routes/profile-customize/index.ts';
import { renderProfilesView } from '../routes/profiles/index.ts';
import { renderSearchView } from '../routes/search/index.ts';
import { renderServersView } from '../routes/servers/index.ts';
import { renderSessionExpiredView } from '../routes/session-expired/index.ts';
import { renderSettingsView } from '../routes/settings/index.ts';
import { renderSoftRegisterView } from '../routes/soft-register/index.ts';
import { renderSyncplayView } from '../routes/syncplay/index.ts';
import { renderTosView } from '../routes/tos/index.ts';
import { renderWatchlistView } from '../routes/watchlist/index.ts';
import { renderWizardView } from '../routes/wizard/index.ts';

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

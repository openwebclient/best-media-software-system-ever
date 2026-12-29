import type { ViewRendererContext } from '../components/index.ts';
import { buildNavItems } from './navItems.ts';
import { APP_ROUTE_METADATA, type ComposerRouteMeta, type ComposerViewId } from './routeTable.ts';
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
import { renderReaderView } from '../routes/reader/index.ts';
import { renderSearchView } from '../routes/search/index.ts';
import { renderServersView } from '../routes/servers/index.ts';
import { renderSessionExpiredView } from '../routes/session-expired/index.ts';
import { renderSettingsView } from '../routes/settings/index.ts';
import { renderSoftRegisterView } from '../routes/soft-register/index.ts';
import { renderSyncplayView } from '../routes/syncplay/index.ts';
import { renderTosView } from '../routes/tos/index.ts';
import { renderWatchlistView } from '../routes/watchlist/index.ts';
import { renderWizardView } from '../routes/wizard/index.ts';

export { APP_ROUTE_METADATA, buildNavItems, type ComposerRouteMeta, type ComposerViewId };

/** Route entry binding a URL pattern directly to its view ID and zero-framework renderer function. */
export interface ComposerRouteDefinition extends ComposerRouteMeta {
  readonly render: (ctx: ViewRendererContext) => void;
}

/** Registry mapping router view identifiers to their zero-framework Custom Element renderers. */
export const VIEW_RENDERERS: Readonly<Record<string, (ctx: ViewRendererContext) => void>> = Object.freeze({
  home: renderHomeView, browse: renderBrowseView, libraries: renderLibrariesView, library: renderLibraryView,
  details: renderDetailsView, player: renderPlayerView, 'open-media': renderOpenMediaView, comics: renderComicsView,
  'live-tv': renderLiveTvView, 'live-countdown': renderLiveCountdownView, 'end-slate': renderEndSlateView,
  search: renderSearchView, calendar: renderCalendarView, lists: renderListsView, watchlist: renderWatchlistView,
  history: renderHistoryView, community: renderCommunityView, syncplay: renderSyncplayView, music: renderMusicView,
  photos: renderPhotosView, downloads: renderDownloadsView, cast: renderCastView, profiles: renderProfilesView,
  'profile-customize': renderProfileCustomizeView, reader: renderReaderView, servers: renderServersView, plans: renderPlansView,
  settings: renderSettingsView, admin: renderAdminView, wizard: renderWizardView, metadata: renderMetadataView,
  auth: renderAuthView, migration: renderMigrationView, 'soft-register': renderSoftRegisterView,
  tos: renderTosView, 'force-update': renderForceUpdateView, 'session-expired': renderSessionExpiredView,
  onboarding: renderOnboardingView, error: renderErrorView,
});

/** Canonical route table mapping URL patterns 1:1 to zero-framework route view renderers. */
export const APP_ROUTES: ReadonlyArray<ComposerRouteDefinition> = Object.freeze(
  APP_ROUTE_METADATA.map((entry) => Object.freeze({
    ...entry,
    render: VIEW_RENDERERS[entry.view] ?? renderErrorView,
  })),
);

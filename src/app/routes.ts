import type { ViewRendererContext } from '../components/index.ts';
import { buildNavItems } from './navItems.ts';
import { APP_ROUTE_METADATA, APP_VIEW_ID, type ComposerRouteMeta, type ComposerViewId } from './composerRoutes.ts';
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

/** Registry mapping router view identifiers to their zero-framework Custom Element renderers. */
export const VIEW_RENDERERS: Readonly<Record<ComposerViewId, (ctx: ViewRendererContext) => void>> = {
  [APP_VIEW_ID.HOME]: renderHomeView, [APP_VIEW_ID.BROWSE]: renderBrowseView,
  [APP_VIEW_ID.LIBRARIES]: renderLibrariesView, [APP_VIEW_ID.LIBRARY]: renderLibraryView,
  [APP_VIEW_ID.DETAILS]: renderDetailsView, [APP_VIEW_ID.PLAYER]: renderPlayerView,
  [APP_VIEW_ID.OPEN_MEDIA]: renderOpenMediaView, [APP_VIEW_ID.COMICS]: renderComicsView,
  [APP_VIEW_ID.LIVE_TV]: renderLiveTvView, [APP_VIEW_ID.LIVE_COUNTDOWN]: renderLiveCountdownView,
  [APP_VIEW_ID.END_SLATE]: renderEndSlateView, [APP_VIEW_ID.SEARCH]: renderSearchView,
  [APP_VIEW_ID.CALENDAR]: renderCalendarView, [APP_VIEW_ID.LISTS]: renderListsView,
  [APP_VIEW_ID.WATCHLIST]: renderWatchlistView, [APP_VIEW_ID.HISTORY]: renderHistoryView,
  [APP_VIEW_ID.COMMUNITY]: renderCommunityView, [APP_VIEW_ID.SYNCPLAY]: renderSyncplayView,
  [APP_VIEW_ID.MUSIC]: renderMusicView, [APP_VIEW_ID.PHOTOS]: renderPhotosView,
  [APP_VIEW_ID.DOWNLOADS]: renderDownloadsView, [APP_VIEW_ID.CAST]: renderCastView,
  [APP_VIEW_ID.PROFILES]: renderProfilesView, [APP_VIEW_ID.PROFILE_CUSTOMIZE]: renderProfileCustomizeView,
  [APP_VIEW_ID.READER]: renderReaderView, [APP_VIEW_ID.SERVERS]: renderServersView,
  [APP_VIEW_ID.PLANS]: renderPlansView, [APP_VIEW_ID.SETTINGS]: renderSettingsView,
  [APP_VIEW_ID.ADMIN]: renderAdminView, [APP_VIEW_ID.WIZARD]: renderWizardView,
  [APP_VIEW_ID.METADATA]: renderMetadataView, [APP_VIEW_ID.AUTH]: renderAuthView,
  [APP_VIEW_ID.MIGRATION]: renderMigrationView, [APP_VIEW_ID.SOFT_REGISTER]: renderSoftRegisterView,
  [APP_VIEW_ID.TOS]: renderTosView, [APP_VIEW_ID.FORCE_UPDATE]: renderForceUpdateView,
  [APP_VIEW_ID.SESSION_EXPIRED]: renderSessionExpiredView, [APP_VIEW_ID.ONBOARDING]: renderOnboardingView,
  [APP_VIEW_ID.ERROR]: renderErrorView,
};

export const APP_ROUTES: ReadonlyArray<ComposerRouteMeta & { readonly render: (ctx: ViewRendererContext) => void }> =
  APP_ROUTE_METADATA.map((e) => ({ ...e, render: VIEW_RENDERERS[e.view] }));

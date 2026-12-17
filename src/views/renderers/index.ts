import {
  renderDetailsView,
  renderHistoryView,
  renderHomeOrBrowse,
  renderLibrariesView,
  renderSearchView,
  renderWatchlistView,
  type ViewRendererContext,
} from './catalogViews.ts';
import {
  renderAuthView,
  renderCastView,
  renderDownloadsView,
  renderEndSlateView,
  renderLiveCountdownView,
  renderLiveTvView,
  renderPlansView,
  renderProfilesView,
  renderSettingsView,
  renderSourceView,
  renderSyncPlayView,
} from './ecosystemViews.ts';
import {
  renderCalendarView,
  renderCommunityView,
  renderListsView,
  renderMigrationView,
  renderSoftRegisterView,
} from './consumerWebViews.ts';
import {
  renderBooksView,
  renderMetadataView,
  renderMusicView,
  renderPhotosView,
  renderServerAdminConsoleView,
  renderServersView,
  renderWizardView,
} from './jellyfinViews.ts';
import {
  renderForceUpdateView,
  renderOnboardingView,
  renderProfileCustomizeView,
  renderSessionExpiredView,
  renderTosView,
} from './lifecycleViews.ts';

export { enrichCarouselCardArtwork, resolveCatalogArtworkUrl } from './artworkResolver.ts';
export type ViewRendererFn = (ctx: ViewRendererContext) => void;

/** Registry mapping router view identifiers to their zero-framework Custom Element renderers. */
export const VIEW_RENDERERS: Readonly<Record<string, ViewRendererFn>> = Object.freeze({
  home: renderHomeOrBrowse,
  browse: renderHomeOrBrowse,
  source: renderSourceView,
  libraries: renderLibrariesView,
  details: renderDetailsView,
  'end-slate': renderEndSlateView,
  'live-tv': renderLiveTvView,
  'live-countdown': renderLiveCountdownView,
  syncplay: renderSyncPlayView,
  downloads: renderDownloadsView,
  cast: renderCastView,
  search: renderSearchView,
  calendar: renderCalendarView,
  lists: renderListsView,
  community: renderCommunityView,
  watchlist: renderWatchlistView,
  history: renderHistoryView,
  profiles: renderProfilesView,
  'profile-customize': renderProfileCustomizeView,
  plans: renderPlansView,
  settings: renderSettingsView,
  admin: renderServerAdminConsoleView,
  music: renderMusicView,
  books: renderBooksView,
  photos: renderPhotosView,
  servers: renderServersView,
  wizard: renderWizardView,
  metadata: renderMetadataView,
  auth: renderAuthView,
  migration: renderMigrationView,
  'soft-register': renderSoftRegisterView,
  tos: renderTosView,
  'force-update': renderForceUpdateView,
  'session-expired': renderSessionExpiredView,
  onboarding: renderOnboardingView,
});

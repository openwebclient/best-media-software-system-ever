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
  renderAdminView,
  renderAuthView,
  renderCastView,
  renderDownloadsView,
  renderEndSlateView,
  renderLiveCountdownView,
  renderLiveTvView,
  renderPlansView,
  renderProfilesView,
  renderSettingsView,
  renderSyncPlayView,
} from './ecosystemViews.ts';
import {
  renderForceUpdateView,
  renderOnboardingView,
  renderProfileCustomizeView,
  renderSessionExpiredView,
  renderTosView,
} from './lifecycleViews.ts';

export type ViewRendererFn = (ctx: ViewRendererContext) => void;

export const VIEW_RENDERERS: Readonly<Record<string, ViewRendererFn>> = Object.freeze({
  home: renderHomeOrBrowse,
  browse: renderHomeOrBrowse,
  libraries: renderLibrariesView,
  details: renderDetailsView,
  'end-slate': renderEndSlateView,
  'live-tv': renderLiveTvView,
  'live-countdown': renderLiveCountdownView,
  syncplay: renderSyncPlayView,
  downloads: renderDownloadsView,
  cast: renderCastView,
  search: renderSearchView,
  watchlist: renderWatchlistView,
  history: renderHistoryView,
  profiles: renderProfilesView,
  'profile-customize': renderProfileCustomizeView,
  plans: renderPlansView,
  settings: renderSettingsView,
  admin: renderAdminView,
  auth: renderAuthView,
  tos: renderTosView,
  'force-update': renderForceUpdateView,
  'session-expired': renderSessionExpiredView,
  onboarding: renderOnboardingView,
});

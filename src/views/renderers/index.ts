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
  plans: renderPlansView,
  settings: renderSettingsView,
  admin: renderAdminView,
  auth: renderAuthView,
});

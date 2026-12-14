import {
  renderDetailsView,
  renderHistoryView,
  renderHomeOrBrowse,
  renderLibrariesView,
  renderSearchView,
  renderWatchlistView,
} from './catalogViews.js';
import {
  renderAdminView,
  renderAuthView,
  renderCastView,
  renderDownloadsView,
  renderLiveTvView,
  renderPlansView,
  renderProfilesView,
  renderSettingsView,
  renderSyncPlayView,
} from './ecosystemViews.js';

export const VIEW_RENDERERS = Object.freeze({
  home: renderHomeOrBrowse,
  browse: renderHomeOrBrowse,
  libraries: renderLibrariesView,
  details: renderDetailsView,
  'live-tv': renderLiveTvView,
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

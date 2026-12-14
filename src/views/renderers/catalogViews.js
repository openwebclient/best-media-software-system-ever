import {
  selectCatalogState,
  selectSelectedItem,
  selectWatchHistory,
  selectWatchlist,
} from '../../selectors/index.js';

export function renderHomeOrBrowse({ view, state, viewHost }) {
  const catalog = selectCatalogState(state);
  if (view === 'home' && catalog.hero) {
    const hero = document.createElement('sbc-hero');
    hero.item = catalog.hero;
    viewHost.appendChild(hero);
  }
  for (const rail of catalog.rails || []) {
    const railEl = document.createElement(
      view === 'browse' ? 'sbc-recycler-rail' : 'sbc-carousel',
    );
    railEl.titleText = rail.title;
    railEl.items = rail.items;
    viewHost.appendChild(railEl);
  }
}

export function renderLibrariesView({ state, viewHost }) {
  const libs = state.libraries || [];
  const carousel = document.createElement('sbc-carousel');
  carousel.titleText = `Media Libraries (${libs.length})`;
  carousel.items = libs.map((l) => ({
    id: l.id,
    title: l.name,
    kind: l.kind,
    rating: 'LIB',
    durationLabel: '',
  }));
  viewHost.appendChild(carousel);
}

export function renderDetailsView({ state, viewHost }) {
  const catalog = selectCatalogState(state);
  const details = document.createElement('sbc-content-details');
  details.item = selectSelectedItem(state) || catalog.hero;
  viewHost.appendChild(details);
}

export function renderSearchView({ app, state, viewHost }) {
  const catalog = selectCatalogState(state);
  const search = document.createElement('sbc-search-view');
  search.query = catalog.query;
  search.results = catalog.searchResults;
  search.showVirtualKeyboard = Boolean(app.deviceContext.requiresVirtualKeyboard);
  viewHost.appendChild(search);
}

export function renderWatchlistView({ state, viewHost }) {
  const watchlist = selectWatchlist(state);
  const carousel = document.createElement('sbc-carousel');
  carousel.titleText = `Watchlist (${watchlist.length})`;
  carousel.items = watchlist;
  viewHost.appendChild(carousel);
}

export function renderHistoryView({ state, viewHost }) {
  const history = selectWatchHistory(state);
  const carousel = document.createElement('sbc-carousel');
  carousel.titleText = `Watch History (${history.length})`;
  carousel.items = history;
  viewHost.appendChild(carousel);
}

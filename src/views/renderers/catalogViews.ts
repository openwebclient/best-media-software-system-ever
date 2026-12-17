import type {
  CarouselCardItem,
  ContentDetailsItem,
  RouteState,
  SbcCarousel,
  SbcContentDetails,
  SbcHero,
  SbcRecyclerRail,
  SbcSearchView,
} from 'shared-browser-client-components';
import {
  selectCatalogState,
  selectSelectedItem,
  selectWatchHistory,
  selectWatchlist,
} from '../../selectors/index.ts';
import type { ComposerApp, ComposerState } from '../../types.ts';

/** Shared rendering context passed to each route view renderer in `VIEW_RENDERERS`. */
export interface ViewRendererContext {
  app: ComposerApp;
  view: string;
  route: RouteState;
  state: ComposerState;
  viewHost: HTMLElement;
}

export function renderHomeOrBrowse({ view, state, viewHost }: ViewRendererContext): void {
  const catalog = selectCatalogState(state);
  if (view === 'home' && catalog.hero) {
    const hero = document.createElement('sbc-hero') as SbcHero;
    const h = catalog.hero;
    hero.item = {
      id: String(h['id'] ?? ''),
      title: String(h['title'] ?? ''),
      kind: typeof h['kind'] === 'string' ? h['kind'] : undefined,
      rating: typeof h['rating'] === 'string' ? h['rating'] : undefined,
      synopsis: typeof h['synopsis'] === 'string' ? h['synopsis'] : undefined,
      year: typeof h['year'] === 'number' ? h['year'] : null,
      durationLabel: typeof h['durationLabel'] === 'string' ? h['durationLabel'] : undefined,
      backdropUrl: typeof h['backdropUrl'] === 'string' ? h['backdropUrl'] : undefined,
      posterUrl: typeof h['posterUrl'] === 'string' ? h['posterUrl'] : undefined,
      previewUrl: typeof h['previewUrl'] === 'string' ? h['previewUrl'] : undefined,
    };

    viewHost.appendChild(hero);
  }
  for (const rail of (catalog.rails || []) as Array<{ title: string; items: CarouselCardItem[] }>) {
    const railEl = document.createElement(
      view === 'browse' ? 'sbc-recycler-rail' : 'sbc-carousel',
    ) as SbcCarousel | SbcRecyclerRail;
    railEl.titleText = rail.title;
    railEl.items = rail.items;
    viewHost.appendChild(railEl);
  }
}

export function renderLibrariesView({ state, viewHost }: ViewRendererContext): void {
  const libs = state.libraries || [];
  const carousel = document.createElement('sbc-carousel') as SbcCarousel;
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

export function renderDetailsView({ state, viewHost }: ViewRendererContext): void {
  const catalog = selectCatalogState(state);
  const details = document.createElement('sbc-content-details') as SbcContentDetails;
  details.item = (selectSelectedItem(state) || catalog.hero) as ContentDetailsItem | null;
  viewHost.appendChild(details);
}

export function renderSearchView({ app, state, viewHost }: ViewRendererContext): void {
  const catalog = selectCatalogState(state);
  const search = document.createElement('sbc-search-view') as SbcSearchView;

  search.query = catalog.query;
  search.results = catalog.searchResults.map((r) => ({
    id: String(r['id'] ?? ''),
    title: String(r['title'] ?? ''),
    kind: typeof r['kind'] === 'string' ? r['kind'] : undefined,
    rating: typeof r['rating'] === 'string' ? r['rating'] : undefined,
    durationLabel: typeof r['durationLabel'] === 'string' ? r['durationLabel'] : undefined,
  }));
  search.showVirtualKeyboard = Boolean(app.deviceContext.requiresVirtualKeyboard);

  viewHost.appendChild(search);
}

export function renderWatchlistView({ state, viewHost }: ViewRendererContext): void {
  const watchlist = selectWatchlist(state);
  const carousel = document.createElement('sbc-carousel') as SbcCarousel;
  carousel.titleText = `Watchlist (${watchlist.length})`;
  carousel.items = watchlist.map((w) => ({
    id: String(w['id'] ?? ''),
    title: String(w['title'] ?? ''),
    kind: typeof w['kind'] === 'string' ? w['kind'] : undefined,
    rating: typeof w['rating'] === 'string' ? w['rating'] : undefined,
    durationLabel: typeof w['durationLabel'] === 'string' ? w['durationLabel'] : undefined,
  }));
  viewHost.appendChild(carousel);
}

export function renderHistoryView({ state, viewHost }: ViewRendererContext): void {
  const history = selectWatchHistory(state);
  const carousel = document.createElement('sbc-carousel') as SbcCarousel;
  carousel.titleText = `Watch History (${history.length})`;
  carousel.items = history.map((h) => ({
    id: String(h['id'] ?? ''),
    title: String(h['title'] ?? ''),
    kind: typeof h['kind'] === 'string' ? h['kind'] : undefined,
    rating: typeof h['rating'] === 'string' ? h['rating'] : undefined,
    durationLabel: typeof h['durationLabel'] === 'string' ? h['durationLabel'] : undefined,
  }));
  viewHost.appendChild(carousel);
}

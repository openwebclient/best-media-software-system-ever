import type {
  CarouselCardItem,
  ContentDetailsItem,
  HeroItemLike,
  RouteState,
  SbcCarousel,
  SbcContentDetails,
  SbcHero,
  SbcRecyclerRail,
  SbcSearchView,
  SearchResultItem,
} from 'shared-browser-client-components';
import {
  selectCatalogState,
  selectSelectedItem,
  selectWatchHistory,
  selectWatchlist,
} from '../../selectors/index.ts';
import type { ComposerApp, ComposerState } from '../../types.ts';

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
    hero.item = catalog.hero as unknown as HeroItemLike;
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
  search.results = catalog.searchResults as unknown as SearchResultItem[];
  search.showVirtualKeyboard = Boolean(app.deviceContext.requiresVirtualKeyboard);
  viewHost.appendChild(search);
}

export function renderWatchlistView({ state, viewHost }: ViewRendererContext): void {
  const watchlist = selectWatchlist(state);
  const carousel = document.createElement('sbc-carousel') as SbcCarousel;
  carousel.titleText = `Watchlist (${watchlist.length})`;
  carousel.items = watchlist as unknown as CarouselCardItem[];
  viewHost.appendChild(carousel);
}

export function renderHistoryView({ state, viewHost }: ViewRendererContext): void {
  const history = selectWatchHistory(state);
  const carousel = document.createElement('sbc-carousel') as SbcCarousel;
  carousel.titleText = `Watch History (${history.length})`;
  carousel.items = history as unknown as CarouselCardItem[];
  viewHost.appendChild(carousel);
}

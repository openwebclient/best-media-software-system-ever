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
import { enrichCarouselCardArtwork, resolveCatalogArtworkUrl } from './artworkResolver.ts';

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
  const isHome = view === 'home';

  if (isHome && catalog.hero) {
    const hero = document.createElement('sbc-hero') as SbcHero;
    const h = catalog.hero;
    const heroId = String(h['id'] ?? '');
    const heroArt = resolveCatalogArtworkUrl(heroId, h['backdropUrl'] ?? h['posterUrl']);

    hero.setAttribute('full-bleed', '');
    hero.item = {
      id: heroId,
      title: String(h['title'] ?? ''),
      kind: typeof h['kind'] === 'string' ? h['kind'] : undefined,
      rating: typeof h['rating'] === 'string' ? h['rating'] : undefined,
      synopsis: typeof h['synopsis'] === 'string' ? h['synopsis'] : undefined,
      year: typeof h['year'] === 'number' ? h['year'] : null,
      durationLabel: typeof h['durationLabel'] === 'string' ? h['durationLabel'] : undefined,
      backdropUrl: heroArt,
      posterUrl: heroArt,
      previewUrl: typeof h['previewUrl'] === 'string' ? h['previewUrl'] : undefined,
    };

    viewHost.appendChild(hero);
  }

  const railsContainer = isHome ? document.createElement('div') : viewHost;
  if (isHome) {
    railsContainer.className = 'bmsse-home-rails';
  }

  for (const rail of (catalog.rails || []) as Array<{ title: string; items: CarouselCardItem[] }>) {
    const railEl = document.createElement(
      view === 'browse' ? 'sbc-recycler-rail' : 'sbc-carousel',
    ) as SbcCarousel | SbcRecyclerRail;

    railEl.titleText = rail.title;
    railEl.items = rail.items.map(enrichCarouselCardArtwork);
    railsContainer.appendChild(railEl);
  }

  if (isHome) {
    viewHost.appendChild(railsContainer);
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
  const raw = (selectSelectedItem(state) || catalog.hero) as ContentDetailsItem | null;

  if (raw) {
    const art = resolveCatalogArtworkUrl(String(raw.id ?? ''), raw.backdropUrl ?? raw.posterUrl);
    details.item = art ? { ...raw, posterUrl: art, backdropUrl: art } : raw;
  } else {
    details.item = null;
  }

  viewHost.appendChild(details);
}

function toCatalogCardItem(entry: Record<string, unknown>): CarouselCardItem {
  const id = String(entry['id'] ?? '');
  const art = resolveCatalogArtworkUrl(id, entry['backdropUrl'] ?? entry['posterUrl'], entry['artSlug']);

  return {
    id,
    title: String(entry['title'] ?? ''),
    kind: typeof entry['kind'] === 'string' ? entry['kind'] : undefined,
    rating: typeof entry['rating'] === 'string' ? entry['rating'] : undefined,
    durationLabel: typeof entry['durationLabel'] === 'string' ? entry['durationLabel'] : undefined,
    posterUrl: art,
    backdropUrl: art,
  };
}

export function renderSearchView({ app, state, viewHost }: ViewRendererContext): void {
  const catalog = selectCatalogState(state);
  const search = document.createElement('sbc-search-view') as SbcSearchView;

  search.query = catalog.query;
  search.results = catalog.searchResults.map(toCatalogCardItem);
  search.showVirtualKeyboard = Boolean(app.deviceContext.requiresVirtualKeyboard);

  viewHost.appendChild(search);
}

export function renderWatchlistView({ state, viewHost }: ViewRendererContext): void {
  const watchlist = selectWatchlist(state);
  const carousel = document.createElement('sbc-carousel') as SbcCarousel;

  carousel.titleText = `Watchlist (${watchlist.length})`;
  carousel.items = watchlist.map(toCatalogCardItem);

  viewHost.appendChild(carousel);
}

export function renderHistoryView({ state, viewHost }: ViewRendererContext): void {
  const history = selectWatchHistory(state);
  const carousel = document.createElement('sbc-carousel') as SbcCarousel;

  carousel.titleText = `Watch History (${history.length})`;
  carousel.items = history.map(toCatalogCardItem);

  viewHost.appendChild(carousel);
}

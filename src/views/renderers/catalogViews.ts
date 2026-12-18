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
import { enrichCarouselCardArtwork, mountEl, resolveCatalogArtworkUrl } from './artworkResolver.ts';

/** Shared rendering context passed to each route view renderer in `VIEW_RENDERERS`. */
export interface ViewRendererContext {
  app: ComposerApp;
  view: string;
  route: RouteState;
  state: ComposerState;
  viewHost: HTMLElement;
}

const optStr = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

function toCard(entry: Record<string, unknown>): CarouselCardItem {
  const id = String(entry['id'] ?? '');
  const art = resolveCatalogArtworkUrl(id, entry['backdropUrl'] ?? entry['posterUrl'], entry['artSlug']);

  return {
    id,
    title: String(entry['title'] ?? ''),
    kind: optStr(entry['kind']),
    rating: optStr(entry['rating']),
    durationLabel: optStr(entry['durationLabel']),
    posterUrl: art,
    backdropUrl: art,
  };
}

function renderCarousel(viewHost: HTMLElement, titleText: string, items: CarouselCardItem[]): void {
  mountEl<SbcCarousel>(viewHost, 'sbc-carousel', (el) => { el.titleText = titleText; el.items = items; });
}

function renderHomeOrBrowse({ view, state, viewHost }: ViewRendererContext): void {
  const catalog = selectCatalogState(state);
  const isHome = view === 'home';

  if (isHome && catalog.hero) {
    const h = catalog.hero;
    const id = String(h['id'] ?? '');
    const art = resolveCatalogArtworkUrl(id, h['backdropUrl'] ?? h['posterUrl']);

    mountEl<SbcHero>(viewHost, 'sbc-hero', (hero) => {
      hero.setAttribute('full-bleed', '');
      hero.item = {
        id,
        title: String(h['title'] ?? ''),
        kind: optStr(h['kind']),
        rating: optStr(h['rating']),
        synopsis: optStr(h['synopsis']),
        year: typeof h['year'] === 'number' ? h['year'] : null,
        durationLabel: optStr(h['durationLabel']),
        backdropUrl: art,
        posterUrl: art,
        previewUrl: optStr(h['previewUrl']),
      };
    });
  }

  const container = isHome ? mountEl(viewHost, 'div', (d) => { d.className = 'bmsse-home-rails'; }) : viewHost;
  const tag = view === 'browse' ? 'sbc-recycler-rail' : 'sbc-carousel';

  for (const rail of (catalog.rails || []) as Array<{ title: string; items: CarouselCardItem[] }>) {
    mountEl<SbcCarousel | SbcRecyclerRail>(container, tag, (el) => {
      el.titleText = rail.title;
      el.items = rail.items.map(enrichCarouselCardArtwork);
    });
  }
}

/** View renderers for primary catalog, search, details, watchlist, and history routes. */
export const CATALOG_VIEW_RENDERERS: Readonly<Record<string, (ctx: ViewRendererContext) => void>> = {
  home: renderHomeOrBrowse,
  browse: renderHomeOrBrowse,
  libraries: ({ state, viewHost }) => {
    const libs = state.libraries || [];
    renderCarousel(
      viewHost,
      `Media Libraries (${libs.length})`,
      libs.map((l) => ({ id: l.id, title: l.name, kind: l.kind, rating: 'LIB', durationLabel: '' })),
    );
  },
  details: ({ state, viewHost }) => {
    const raw = (selectSelectedItem(state) || selectCatalogState(state).hero) as ContentDetailsItem | null;
    mountEl<SbcContentDetails>(viewHost, 'sbc-content-details', (el) => {
      if (!raw) { el.item = null; return; }
      const art = resolveCatalogArtworkUrl(String(raw.id ?? ''), raw.backdropUrl ?? raw.posterUrl);
      el.item = art ? { ...raw, posterUrl: art, backdropUrl: art } : raw;
    });
  },
  search: ({ app, state, viewHost }) => {
    const catalog = selectCatalogState(state);
    mountEl<SbcSearchView>(viewHost, 'sbc-search-view', (el) => {
      el.query = catalog.query;
      el.results = catalog.searchResults.map(toCard);
      el.showVirtualKeyboard = Boolean(app.deviceContext.requiresVirtualKeyboard);
    });
  },
  watchlist: ({ state, viewHost }) => {
    const items = selectWatchlist(state);
    renderCarousel(viewHost, `Watchlist (${items.length})`, items.map(toCard));
  },
  history: ({ state, viewHost }) => {
    const items = selectWatchHistory(state);
    renderCarousel(viewHost, `Watch History (${items.length})`, items.map(toCard));
  },
};

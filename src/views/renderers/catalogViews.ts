import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import {
  canPlayAmbientPreview,
  detectRuntimeAmbientPreviewGate,
  type CarouselCardItem,
  type ContentDetailsItem,
  type RouteState,
  type SbcCarousel,
  type SbcContentDetails,
  type SbcHero,
  type SbcRecyclerRail,
  type SbcSearchView,
} from 'shared-browser-client-components';
import { selectCatalogState, selectIsItemInWatchlist, selectSelectedItem, selectWatchHistory, selectWatchlist } from '../../selectors/index.ts';
import type { ComposerApp, ComposerState } from '../../types.ts';
import { buildComposerDetailsItem } from './detailsPayload.ts';

const SEED_ART: Readonly<Record<string, string>> = Object.freeze({
  'feature-001': 'sintel', 'series-002': 'fleischer', 'music-003': 'concert', 'doc-004': 'boxing', 'doc-005': 'boxing',
  'combat-006': 'arena', 'scifi-001': 'scifi', 'scifi-007': 'cyberpunk', 'scifi-008': 'cosmos', 'anime-009': 'clockwork', 'anime-010': 'forest', 'doc-011': 'cosmos',
});
const ART_SLUGS = new Set([...Object.values(SEED_ART), 'noir', 'nature']);

/** Creates a custom element, optionally configures it, appends it to `viewHost`, and returns it. */
export function mountEl<T extends HTMLElement>(viewHost: HTMLElement, tag: string, init?: (el: T) => void): T {
  const el = document.createElement(tag) as T;
  init?.(el);
  viewHost.appendChild(el);
  return el;
}

/** Resolves studio-grade raster artwork for built-in seed catalog items while preserving live server URLs. */
export function resolveCatalogArtworkUrl(id: string, rawUrl: unknown, artSlug?: unknown): string | undefined {
  if (typeof rawUrl === 'string' && /^https?:\/\//i.test(rawUrl)) return rawUrl;
  const slug = (typeof artSlug === 'string' && ART_SLUGS.has(artSlug) ? artSlug : null) ?? SEED_ART[id] ?? null;
  if (slug) return typeof window !== 'undefined' ? resolveStaticAssetUrl(`artwork/${slug}.jpg`) : `./artwork/${slug}.jpg`;
  return typeof rawUrl === 'string' ? rawUrl : undefined;
}

/** Enriches a catalog card item with resolved studio key-art URLs when using built-in seed data. */
export function enrichCarouselCardArtwork(item: CarouselCardItem): CarouselCardItem {
  const r = resolveCatalogArtworkUrl(String(item.id ?? ''), item.backdropUrl ?? item.posterUrl, (item as Record<string, unknown>)['artSlug']);
  return r ? { ...item, posterUrl: r, backdropUrl: r } : item;
}

/** Shared rendering context passed to each route view renderer in `VIEW_RENDERERS`. */
export interface ViewRendererContext { app: ComposerApp; view: string; route: RouteState; state: ComposerState; viewHost: HTMLElement; }

/** Capability and accessibility inputs governing gated muted hero video preview playback. */
export interface HeroPreviewGateInput {
  readonly clientClass?: string;
  readonly isAnOldDevice?: boolean;
  readonly prefersReducedMotion?: boolean;
  readonly lowMemoryMode?: boolean;
  readonly saveData?: boolean;
}

const optStr = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

/** Returns true only when muted hero preview video is safe for device, memory, bandwidth, and motion preferences. */
export function canAutoplayHeroPreview(i: HeroPreviewGateInput): boolean {
  return i.clientClass !== 'console' && canPlayAmbientPreview({
    clientClass: i.clientClass,
    reducedMotion: i.prefersReducedMotion,
    lowMemoryMode: (i.lowMemoryMode || i.isAnOldDevice) ? true : undefined,
    saveData: i.saveData,
  });
}

function isHeroPreviewAllowed(app: ComposerApp): boolean {
  const mem = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory : undefined;
  const lowMem = Boolean(app.deviceContext?.isAnOldDevice || app.featureFlags?.getAll?.()['lowMemoryMode'] || (typeof mem === 'number' && mem <= 2));
  const gate = detectRuntimeAmbientPreviewGate({ clientClass: app.deviceContext?.clientClass, lowMemoryMode: lowMem || undefined });
  return app.deviceContext?.clientClass !== 'console' && canPlayAmbientPreview(gate);
}

function toCard(e: Record<string, unknown>): CarouselCardItem {
  const id = String(e['id'] ?? ''), art = resolveCatalogArtworkUrl(id, e['backdropUrl'] ?? e['posterUrl'], e['artSlug']);
  return { id, title: String(e['title'] ?? ''), kind: optStr(e['kind']), rating: optStr(e['rating']), durationLabel: optStr(e['durationLabel']), posterUrl: art, backdropUrl: art };
}

const renderCarousel = (h: HTMLElement, titleText: string, items: CarouselCardItem[]): void => {
  mountEl<SbcCarousel>(h, 'sbc-carousel', (el) => { el.titleText = titleText; el.items = items; });
};

function renderHomeOrBrowse({ app, view, state, viewHost }: ViewRendererContext): void {
  const catalog = selectCatalogState(state), isHome = view === 'home';

  if (isHome && catalog.hero) {
    const h = catalog.hero, id = String(h['id'] ?? ''), art = resolveCatalogArtworkUrl(id, h['backdropUrl'] ?? h['posterUrl']);
    const allow = isHeroPreviewAllowed(app), inList = selectIsItemInWatchlist(state, id);
    mountEl<SbcHero>(viewHost, 'sbc-hero', (hero) => {
      hero.setAttribute('full-bleed', '');
      hero.setAttribute('data-preview-gated', allow ? 'enabled' : 'suppressed');
      hero.autoplayPreview = allow;
      hero.inWatchlist = inList;
      hero.item = {
        id, title: String(h['title'] ?? ''), kind: optStr(h['kind']), rating: optStr(h['rating']),
        synopsis: optStr(h['synopsis']), year: typeof h['year'] === 'number' ? h['year'] : null,
        durationLabel: optStr(h['durationLabel']), backdropUrl: art, posterUrl: art,
        previewUrl: allow ? optStr(h['previewUrl']) : undefined, inWatchlist: inList,
      };
    });
  }

  const container = isHome ? mountEl(viewHost, 'div', (d) => { d.className = 'bmsse-home-rails'; }) : viewHost;
  const tag = view === 'browse' ? 'sbc-recycler-rail' : 'sbc-carousel';
  for (const rail of (catalog.rails || []) as Array<{ title: string; items: CarouselCardItem[] }>) {
    mountEl<SbcCarousel | SbcRecyclerRail>(container, tag, (el) => { el.titleText = rail.title; el.items = rail.items.map(enrichCarouselCardArtwork); });
  }
}

/** View renderers for primary catalog, search, details, watchlist, and history routes. */
export const CATALOG_VIEW_RENDERERS: Readonly<Record<string, (ctx: ViewRendererContext) => void>> = {
  home: renderHomeOrBrowse,
  browse: renderHomeOrBrowse,
  libraries: ({ state, viewHost }) => {
    const libs = state.libraries || [];
    renderCarousel(viewHost, `Media Libraries (${libs.length})`, libs.map((l) => ({ id: l.id, title: l.name, kind: l.kind, rating: 'LIB', durationLabel: '' })));
  },
  details: ({ route, state, viewHost }) => {
    const cat = selectCatalogState(state);
    const sel = selectSelectedItem(state) as ContentDetailsItem | null;
    const rid = route?.params?.['id'];
    const byId = rid && sel?.id !== rid
      ? (cat.rails.flatMap((r) => (Array.isArray(r['items']) ? (r['items'] as ContentDetailsItem[]) : [])).find((x) => x?.id === rid) ?? null)
      : null;
    const raw = byId || sel || (cat.hero as ContentDetailsItem | null);

    mountEl<SbcContentDetails>(viewHost, 'sbc-content-details', (el) => {
      if (!raw) { el.item = null; return; }
      const id = String(raw.id ?? ''), inList = selectIsItemInWatchlist(state, id);
      const art = resolveCatalogArtworkUrl(id, raw.backdropUrl ?? raw.posterUrl);
      el.inWatchlist = inList;
      el.item = buildComposerDetailsItem(raw, inList, art);
    });
  },
  search: ({ app, state, viewHost }) => {
    const c = selectCatalogState(state);
    mountEl<SbcSearchView>(viewHost, 'sbc-search-view', (el) => { el.query = c.query; el.results = c.searchResults.map(toCard); el.showVirtualKeyboard = Boolean(app.deviceContext.requiresVirtualKeyboard); });
  },
  watchlist: ({ state, viewHost }) => { const i = selectWatchlist(state); renderCarousel(viewHost, `Watchlist (${i.length})`, i.map(toCard)); },
  history: ({ state, viewHost }) => { const i = selectWatchHistory(state); renderCarousel(viewHost, `Watch History (${i.length})`, i.map(toCard)); },
};

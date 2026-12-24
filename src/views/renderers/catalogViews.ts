import {
  canPlayAmbientPreview, DEFAULT_LIVE_CHANNELS, detectRuntimeAmbientPreviewGate,
  type CarouselCardItem, type ContentDetailsItem, type SbcCarousel,
  type SbcContentDetails, type SbcHero, type SbcSearchView,
} from 'shared-browser-client-components';
import { selectCatalogState, selectIsItemInWatchlist, selectLiveTvState, selectSelectedItem, selectWatchHistory, selectWatchlist } from '../../selectors/index.ts';
import type { ComposerApp, ComposerState } from '../../types.ts';
import { renderBrowseCatalogView } from './browseCatalogView.ts';
import { buildComposerDetailsItem } from './detailsPayload.ts';
import { renderLibrariesIndexView, renderLibraryCollectionView } from './libraryViews.ts';
import {
  enrichCarouselCardArtwork, mountEl, renderListOrEmpty, renderPanelHeader, resolveCatalogArtworkUrl,
  type ViewRendererContext,
} from './rendererPrimitives.ts';

export { enrichCarouselCardArtwork, mountEl, resolveCatalogArtworkUrl, type ViewRendererContext } from './rendererPrimitives.ts';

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

function renderHomeView({ app, state, viewHost }: ViewRendererContext): void {
  const catalog = selectCatalogState(state);

  if (catalog.hero) {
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

  const container = mountEl(viewHost, 'div', (d) => { d.className = 'bmsse-home-rails'; });
  for (const rail of (catalog.rails || []) as Array<{ title: string; items: CarouselCardItem[] }>) {
    mountEl<SbcCarousel>(container, 'sbc-carousel', (el) => { el.titleText = rail.title; el.items = rail.items.map(enrichCarouselCardArtwork); });
  }
}

function findLiveChannelAsDetails(state: ComposerState, id: string): ContentDetailsItem | null {
  const fromStore = selectLiveTvState(state).channels.find((c) => String(c['id'] ?? '') === id);
  if (fromStore) {
    const title = optStr(fromStore['title']) ?? optStr(fromStore['name']) ?? id;
    const nowPlaying = optStr(fromStore['nowPlaying']);
    const nextUp = optStr(fromStore['nextUp']);
    const synopsis = optStr(fromStore['synopsis'])
      ?? (nowPlaying ? `Live broadcast · Now playing: ${nowPlaying}${nextUp ? ` · Up next: ${nextUp}` : ''}` : 'Live IPTV broadcast channel.');
    return { id, title, kind: 'LIVE', synopsis, streamUrl: optStr(fromStore['streamUrl']), isLive: true };
  }

  const preset = DEFAULT_LIVE_CHANNELS.find((c) => String(c.id ?? '') === id);
  if (!preset) return null;

  const presetId = String(preset.id ?? id);
  const presetTitle = optStr(preset.title) ?? optStr(Reflect.get(preset, 'name')) ?? presetId;
  const presetNow = optStr(Reflect.get(preset, 'nowPlaying'));
  const presetNext = optStr(Reflect.get(preset, 'nextUp'));

  const synopsis = optStr(preset.synopsis)
    ?? (presetNow ? `Live broadcast · Now playing: ${presetNow}${presetNext ? ` · Up next: ${presetNext}` : ''}` : 'Live 24/7 IPTV broadcast channel.');
  return { id: presetId, title: presetTitle, kind: 'LIVE', synopsis, streamUrl: optStr(preset.streamUrl), isLive: true };
}

/** View renderers for primary catalog, browse filters, libraries, collections, search, details, watchlist, and history routes. */
export const CATALOG_VIEW_RENDERERS: Readonly<Record<string, (ctx: ViewRendererContext) => void>> = {
  home: renderHomeView,
  browse: renderBrowseCatalogView,
  libraries: renderLibrariesIndexView,
  'library-details': renderLibraryCollectionView,
  details: ({ route, state, viewHost }) => {
    const cat = selectCatalogState(state);
    const sel = selectSelectedItem(state) as ContentDetailsItem | null;
    const rid = route?.params?.['id'];
    const byId = rid && sel?.id !== rid
      ? (cat.rails.flatMap((r) => (Array.isArray(r['items']) ? (r['items'] as ContentDetailsItem[]) : [])).find((x) => x?.id === rid)
        ?? findLiveChannelAsDetails(state, rid))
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
    renderPanelHeader(viewHost, 'Search Catalog', 'Try searching "Sintel", "Joe Louis", "Boxing", "Grappling", "Steel", "Fleischer", or "Bunny".');
    const c = selectCatalogState(state);
    mountEl<SbcSearchView>(viewHost, 'sbc-search-view', (el) => { el.query = c.query; el.results = c.searchResults.map(toCard); el.showVirtualKeyboard = Boolean(app.deviceContext.requiresVirtualKeyboard); });
  },
  watchlist: ({ state, viewHost }) => {
    renderListOrEmpty(
      viewHost, 'My List', 'Titles you save via "+ Add to List" on the Home hero or any details page appear here immediately.',
      'Your list is empty. Go to <strong>Home</strong> and click <strong>+ Add to List</strong> to save a title.',
      selectWatchlist(state).map(toCard),
    );
  },
  history: ({ state, viewHost }) => {
    renderListOrEmpty(
      viewHost, 'Watch History', 'Recently played movies, episodes, and live broadcasts across this profile.',
      'No watch history yet. Play any title from <strong>Home</strong> or <strong>Browse</strong> to track progress here.',
      selectWatchHistory(state).map(toCard),
    );
  },
};

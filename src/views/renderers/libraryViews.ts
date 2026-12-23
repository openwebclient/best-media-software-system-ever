import {
  DEFAULT_LIVE_CHANNELS,
  type CarouselCardItem,
  type ContentDetailsItem,
  type SbcCarousel,
  type SbcContentDetails,
} from 'shared-browser-client-components';
import { selectLibraries, selectLiveTvState, selectSelectedItem } from '../../selectors/index.ts';
import { collectSeedCatalog, toRecordList } from './browseCatalogView.ts';
import { buildLibraryCollectionDetails } from './detailsPayload.ts';
import { mountEl, renderPanelHeader, resolveCatalogArtworkUrl, type ViewRendererContext } from './rendererPrimitives.ts';

const LIB_FALLBACK_NAMES: Readonly<Record<string, string>> = Object.freeze({
  'lib-movies': 'Movies', 'lib-shows': 'TV Shows', 'lib-music': 'Music', 'lib-livetv': 'Live TV', all: 'Featured & Simulcasts',
});
const LIB_ART_FALLBACKS: Readonly<Record<string, string>> = Object.freeze({
  movies: 'sintel', tvshows: 'fleischer', music: 'concert', livetv: 'arena', mixed: 'cyberpunk',
});

/** Renders the `/libraries` index view with studio key-art cards and title counts. */
export function renderLibrariesIndexView({ state, viewHost }: ViewRendererContext): void {
  renderPanelHeader(
    viewHost,
    'Media Libraries',
    'Select any library collection to browse all titles in that library, inspect metadata, or start playback.',
  );

  const libs = selectLibraries(state);
  const seed = collectSeedCatalog(state);
  const liveCount = selectLiveTvState(state).channels.length || DEFAULT_LIVE_CHANNELS.length;

  const cards: CarouselCardItem[] = libs.map((l) => {
    const isLive = l.id === 'lib-livetv' || l.kind === 'livetv';
    const matches = isLive ? [] : seed.filter((it) => l.id === 'all' || it['libraryId'] === l.id);
    const lead = matches[0];
    const art = resolveCatalogArtworkUrl(
      String(lead?.['id'] ?? l.id),
      lead?.['backdropUrl'] ?? lead?.['posterUrl'],
      lead?.['artSlug'] ?? LIB_ART_FALLBACKS[l.kind] ?? 'sintel',
    );
    const count = isLive ? liveCount : matches.length;

    return {
      id: l.id,
      title: l.name,
      kind: l.kind.toUpperCase(),
      rating: 'LIB',
      durationLabel: count > 0 ? `${count} Titles` : '',
      posterUrl: art,
      backdropUrl: art,
    };
  });

  mountEl<SbcCarousel>(viewHost, 'sbc-carousel', (el) => {
    el.titleText = `Media Libraries (${libs.length})`;
    el.items = cards;
  });
}

/** Renders a `/libraries/:id` collection view inside `<sbc-content-details>` (`contentKind: 'collection'`). */
export function renderLibraryCollectionView({ route, state, viewHost }: ViewRendererContext): void {
  const libId = decodeURIComponent(String(route.params['id'] || 'all'));
  const lib = selectLibraries(state).find((l) => l.id === libId) ?? {
    id: libId, name: LIB_FALLBACK_NAMES[libId] ?? libId, kind: libId === 'lib-livetv' ? 'livetv' : 'mixed',
  };

  const sel = selectSelectedItem(state) as ContentDetailsItem | null;
  let items: Array<Record<string, unknown>>;

  if (sel?.id === libId && Array.isArray(sel.collectionItems)) {
    items = sel.collectionItems as Array<Record<string, unknown>>;
  } else if (libId === 'lib-livetv' || lib.kind === 'livetv') {
    const ch = selectLiveTvState(state).channels;
    items = ch.length > 0 ? ch : toRecordList(DEFAULT_LIVE_CHANNELS);
  } else {
    items = collectSeedCatalog(state).filter((it) => libId === 'all' || it['libraryId'] === libId);
  }

  mountEl<SbcContentDetails>(viewHost, 'sbc-content-details', (el) => {
    el.item = buildLibraryCollectionDetails(lib, items, resolveCatalogArtworkUrl);
  });
}

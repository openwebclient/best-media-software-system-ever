import { DEFAULT_LIVE_CHANNELS } from '@openwebclient/backend-contract';
import type { CarouselCardItem } from '@openwebclient/ui-catalog';
import { selectLibraries, selectLiveTvState } from '#selectors';
import { collectSeedCatalog } from '../../features/catalog/index.ts';
import { mountEl, renderPanelHeader, resolveCatalogArtworkUrl, type ViewRendererContext } from '../../components/index.ts';

const LIB_ART_FALLBACKS: Readonly<Record<string, string>> = {
  movies: 'sintel', tvshows: 'fleischer', music: 'concert', livetv: 'arena', mixed: 'cyberpunk',
};

/** Renders the `/libraries` index view with studio key-art cards and title counts. */
export const renderLibrariesView = ({ state, viewHost }: ViewRendererContext): void => {
  renderPanelHeader(viewHost, 'Media Libraries', 'Browse libraries or start playback.');
  const libs = selectLibraries(state), seed = collectSeedCatalog(state);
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
      id: l.id, title: l.name, kind: l.kind.toUpperCase(), rating: 'LIB',
      durationLabel: count > 0 ? `${count} Titles` : '',
      ...(art !== undefined ? { posterUrl: art, backdropUrl: art } : {}),
    };
  });

  mountEl(viewHost, 'sbc-carousel', { titleText: `Media Libraries (${libs.length})`, items: cards });
};

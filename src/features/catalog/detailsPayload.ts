import { buildCatalogItemDetails, formatCatalogDurationLabel } from '@openwebclient/app-kit/catalog';
import type { ContentDetailsItem } from '@openwebclient/ui-catalog';
import { WELL_KNOWN_LIBRARY_ID } from '#types';
import { toCatalogCard } from './catalogHelpers.ts';
import { CATALOG_LABEL_KEY, DEFAULT_CATALOG_LABELS, resolveCatalogLabel } from './catalogCopy.ts';

type ContentDetailsKind = NonNullable<ContentDetailsItem['contentKind']>;

/** Fallback human-readable library names keyed by built-in library ID. */
export const LIB_FALLBACK_NAMES: Readonly<Record<string, string>> = {
  [WELL_KNOWN_LIBRARY_ID.MOVIES]: DEFAULT_CATALOG_LABELS[CATALOG_LABEL_KEY.LIB_MOVIES],
  [WELL_KNOWN_LIBRARY_ID.SHOWS]: DEFAULT_CATALOG_LABELS[CATALOG_LABEL_KEY.LIB_SHOWS],
  [WELL_KNOWN_LIBRARY_ID.MUSIC]: DEFAULT_CATALOG_LABELS[CATALOG_LABEL_KEY.LIB_MUSIC],
  [WELL_KNOWN_LIBRARY_ID.LIVE_TV]: DEFAULT_CATALOG_LABELS[CATALOG_LABEL_KEY.LIB_LIVE_TV],
  'live-tv': DEFAULT_CATALOG_LABELS[CATALOG_LABEL_KEY.LIB_LIVE_TV],
  [WELL_KNOWN_LIBRARY_ID.ALL]: DEFAULT_CATALOG_LABELS[CATALOG_LABEL_KEY.LIB_FEATURED],
};

const inferKind = (raw: ContentDetailsItem): ContentDetailsKind => {
  if (raw.contentKind) return raw.contentKind;
  if (Array.isArray(raw.collectionItems)) return 'collection';

  const k = String(raw.kind ?? '').toUpperCase(), lib = String(raw['libraryId'] ?? '');
  if (k.includes('AUDIO') || k.includes('MUSIC') || lib === WELL_KNOWN_LIBRARY_ID.MUSIC) return 'audio';
  if (raw['isLive'] || /LIVE|CHANNEL|BROADCAST/.test(k)) return 'live';

  if (lib === WELL_KNOWN_LIBRARY_ID.MOVIES && !raw.seasons?.length && !raw.episodes?.length) return 'movie';
  return raw.seasons?.length || raw.episodes?.length || /SERIES|SHOW/.test(k) || String(raw.id ?? '').startsWith('series-') || k.includes('ANIME') ? 'series' : 'movie';
};

const img = (u?: string) => (u ? { posterUrl: u, backdropUrl: u } : {});

/**
 * Builds a `contentKind: 'collection'` `<sbc-content-details>` payload for a media library
 * with breadcrumbs (`Home / Libraries / <Name>`), lead artwork, and clickable title grid items.
 */
export const buildLibraryCollectionDetails = (
  library: { id: string; name: string; kind?: string },
  items: ReadonlyArray<Record<string, unknown>>,
  resolveArt: (id: string, rawUrl: unknown, artSlug?: unknown) => string | undefined,
): ContentDetailsItem => {
  const collectionItems = items.map((e) => {
    const id = String(e['id'] ?? ''), art = resolveArt(id, e['backdropUrl'] ?? e['posterUrl'], e['artSlug']), dur = formatCatalogDurationLabel(e);
    return { ...toCatalogCard(e), year: typeof e['year'] === 'number' || typeof e['year'] === 'string' ? e['year'] : null, ...(dur !== undefined ? { durationLabel: dur } : {}), ...img(art) };
  });
  return {
    id: library.id, title: library.name, contentKind: 'collection',
    synopsis: `Browse all ${collectionItems.length} titles in ${library.name}.`,
    ...img(collectionItems[0]?.posterUrl), genres: [library.name],
    breadcrumbs: [
      { label: resolveCatalogLabel(CATALOG_LABEL_KEY.BREADCRUMB_HOME), path: '/' },
      { label: resolveCatalogLabel(CATALOG_LABEL_KEY.BREADCRUMB_LIBRARIES), path: '/libraries' },
      { label: library.name },
    ],
    collectionItems,
  };
};

/**
 * Enriches a catalog item for `<sbc-content-details>` with resolved content kind,
 * navigation breadcrumbs, watchlist state, artwork, and structured series/live fallbacks.
 */
export const buildComposerDetailsItem = (raw: ContentDetailsItem, inWatchlist: boolean, resolvedArt?: string): ContentDetailsItem => {
  const id = String(raw.id ?? 'item');
  const title = String(raw.title ?? resolveCatalogLabel(CATALOG_LABEL_KEY.DETAILS_FALLBACK_TITLE));
  const contentKind = inferKind(raw);
  const libId = typeof raw['libraryId'] === 'string' ? raw['libraryId'] : '';

  const mapped = buildCatalogItemDetails(
    { ...raw, id, title, kind: contentKind === 'series' ? 'SERIES' : contentKind === 'live' ? 'LIVE' : 'MOVIE', category: contentKind === 'live' ? 'live-tv' : (libId || 'browse') },
    inWatchlist,
    { categoryLabels: LIB_FALLBACK_NAMES, defaultCategoryLabel: resolveCatalogLabel(CATALOG_LABEL_KEY.BREADCRUMB_BROWSE), libraryPathPrefix: contentKind === 'live' ? '/' : '/library/' },
  );

  return {
    ...raw, ...mapped, contentKind, ...img(resolvedArt),
    ...(raw.breadcrumbs?.length ? { breadcrumbs: raw.breadcrumbs } : {}),
    ...(contentKind === 'live' ? {
      liveSchedule: raw.liveSchedule?.length
        ? raw.liveSchedule
        : [
            { timeLabel: resolveCatalogLabel(CATALOG_LABEL_KEY.LIVE_NOW), title },
            { timeLabel: resolveCatalogLabel(CATALOG_LABEL_KEY.LIVE_UP_NEXT), title: `${title} — Replay` },
          ],
    } : {}),
  };
};

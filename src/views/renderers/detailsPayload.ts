import type { ContentDetailsItem, ContentEpisodeLike } from 'shared-browser-client-components';
import { toCatalogCard } from './catalogHelpers.ts';

type ContentDetailsKind = NonNullable<ContentDetailsItem['contentKind']>;
type ContentBreadcrumb = NonNullable<ContentDetailsItem['breadcrumbs']>[number];
type ContentLiveScheduleEntry = NonNullable<ContentDetailsItem['liveSchedule']>[number];
type ContentCollectionEntry = NonNullable<ContentDetailsItem['collectionItems']>[number];

/** Fallback human-readable library names keyed by built-in library ID. */
export const LIB_FALLBACK_NAMES: Readonly<Record<string, string>> = {
  'lib-movies': 'Movies', 'lib-shows': 'TV Shows', 'lib-music': 'Music', 'lib-livetv': 'Live TV', all: 'Featured & Simulcasts',
};

function inferDetailsKind(raw: ContentDetailsItem): ContentDetailsKind {
  if (raw.contentKind) return raw.contentKind;
  if (Array.isArray(raw.collectionItems)) return 'collection';

  const kind = String(raw.kind ?? '').toUpperCase();
  const id = String(raw.id ?? '');
  const libId = String(raw['libraryId'] ?? '');
  if (kind.includes('AUDIO') || kind.includes('MUSIC') || libId === 'lib-music') return 'audio';
  if (Boolean(raw['isLive']) || /LIVE|CHANNEL|BROADCAST/.test(kind)) return 'live';

  const hasSeasons = Array.isArray(raw.seasons) && raw.seasons.length > 0;
  const hasEpisodes = Array.isArray(raw.episodes) && raw.episodes.length > 0;
  if (libId === 'lib-movies' && !hasSeasons && !hasEpisodes) return 'movie';

  if (hasSeasons || hasEpisodes || /SERIES|SHOW/.test(kind) || id.startsWith('series-') || kind.includes('ANIME')) {
    return 'series';
  }
  return 'movie';
}

const nonEmpty = <T>(xs: readonly T[] | undefined, fb: readonly T[]): readonly T[] =>
  (Array.isArray(xs) && xs.length > 0 ? xs : fb);

function formatDurationLabel(entry: Record<string, unknown>): string | undefined {
  if (typeof entry['durationLabel'] === 'string' && entry['durationLabel']) return entry['durationLabel'];
  if (Boolean(entry['isLive'])) return 'LIVE';
  if (typeof entry['durationSec'] === 'number' && entry['durationSec'] > 0) {
    return `${Math.max(1, Math.round(entry['durationSec'] / 60))}m`;
  }
  return undefined;
}

/**
 * Builds a `contentKind: 'collection'` `<sbc-content-details>` payload for a media library
 * with breadcrumbs (`Home / Libraries / <Name>`), lead artwork, and clickable title grid items.
 */
export function buildLibraryCollectionDetails(
  library: { id: string; name: string; kind?: string },
  items: ReadonlyArray<Record<string, unknown>>,
  resolveArt: (id: string, rawUrl: unknown, artSlug?: unknown) => string | undefined,
): ContentDetailsItem {
  const collectionItems: ContentCollectionEntry[] = items.map((entry) => {
    const id = String(entry['id'] ?? '');
    const art = resolveArt(id, entry['backdropUrl'] ?? entry['posterUrl'], entry['artSlug']);
    const durationLabel = formatDurationLabel(entry);
    return {
      ...toCatalogCard(entry),
      year: typeof entry['year'] === 'number' || typeof entry['year'] === 'string' ? entry['year'] : null,
      ...(durationLabel !== undefined ? { durationLabel } : {}),
      ...(art !== undefined ? { posterUrl: art, backdropUrl: art } : {}),
    };
  });

  const lead = collectionItems[0];
  return {
    id: library.id,
    title: library.name,
    contentKind: 'collection',
    synopsis: `Browse all ${collectionItems.length} titles in ${library.name}.`,
    ...(lead?.posterUrl !== undefined ? { posterUrl: lead.posterUrl, backdropUrl: lead.posterUrl } : {}),
    genres: [library.name],
    breadcrumbs: [{ label: 'Home', path: '/' }, { label: 'Libraries', path: '/libraries' }, { label: library.name }],
    collectionItems,
  };
}

/**
 * Enriches a catalog item for `<sbc-content-details>` with resolved content kind,
 * navigation breadcrumbs, watchlist state, artwork, and structured series/live fallbacks.
 */
export function buildComposerDetailsItem(
  raw: ContentDetailsItem,
  inWatchlist: boolean,
  resolvedArt?: string,
): ContentDetailsItem {
  const id = String(raw.id ?? 'item');
  const title = String(raw.title ?? 'Details');
  const contentKind = inferDetailsKind(raw);
  const libId = typeof raw['libraryId'] === 'string' ? raw['libraryId'] : '';
  const libCrumb = libId && libId !== 'all' ? LIB_FALLBACK_NAMES[libId] : undefined;

  const middleCrumb: ContentBreadcrumb = contentKind === 'live'
    ? { label: 'Live TV', path: '/live-tv' }
    : libCrumb
      ? { label: libCrumb, path: `/library/${libId}` }
      : { label: 'Browse', path: '/browse' };

  const breadcrumbs = nonEmpty(raw.breadcrumbs, [{ label: 'Home', path: '/' }, middleCrumb, { label: title }]);

  const base: ContentDetailsItem = {
    ...raw,
    contentKind,
    breadcrumbs,
    inWatchlist,
    ...(resolvedArt ? { posterUrl: resolvedArt, backdropUrl: resolvedArt } : {}),
  };

  if (contentKind === 'series') {
    const seasons = nonEmpty(raw.seasons, [{ id: 's1', title: 'Season 1' }]);
    const episodes = nonEmpty<ContentEpisodeLike>(
      raw.episodes,
      ['Pilot', 'Rising Signal', 'Final Act'].map((t, i) => ({ id: `${id}-s1e${i + 1}`, episodeNumber: i + 1, title: `${title}: ${t}`, durationLabel: i === 2 ? '26m' : '24m' })),
    );
    return { ...base, seasons, activeSeasonId: raw.activeSeasonId ?? seasons[0]?.id ?? 's1', episodes };
  }

  if (contentKind === 'live') {
    const liveSchedule = nonEmpty<ContentLiveScheduleEntry>(raw.liveSchedule, [
      { timeLabel: 'LIVE NOW', title },
      { timeLabel: 'UP NEXT', title: `${title} — Replay` },
    ]);
    return { ...base, liveChannelName: raw.liveChannelName || 'OpenClient Live', liveSchedule };
  }

  return base;
}

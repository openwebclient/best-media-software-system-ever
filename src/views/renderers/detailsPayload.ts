import type {
  ContentDetailsItem,
  ContentEpisodeLike,
} from 'shared-browser-client-components';

type ContentDetailsKind = NonNullable<ContentDetailsItem['contentKind']>;
type ContentBreadcrumb = NonNullable<ContentDetailsItem['breadcrumbs']>[number];
type ContentLiveScheduleEntry = NonNullable<ContentDetailsItem['liveSchedule']>[number];
type ContentCollectionEntry = NonNullable<ContentDetailsItem['collectionItems']>[number];

const LIBRARY_CRUMB_LABELS: Readonly<Record<string, string>> = Object.freeze({
  'lib-movies': 'Movies',
  'lib-shows': 'TV Shows',
  'lib-music': 'Music',
  'lib-livetv': 'Live TV',
});

function inferDetailsKind(raw: ContentDetailsItem): ContentDetailsKind {
  if (raw.contentKind) return raw.contentKind;
  if (Array.isArray(raw.collectionItems)) return 'collection';

  const kind = String(raw.kind ?? '').toUpperCase();
  const id = String(raw.id ?? '');
  const libId = String(raw['libraryId'] ?? '');
  if (Boolean(raw['isLive']) || /LIVE|CHANNEL|BROADCAST/.test(kind)) return 'live';

  const hasSeasons = Array.isArray(raw.seasons) && raw.seasons.length > 0;
  const hasEpisodes = Array.isArray(raw.episodes) && raw.episodes.length > 0;
  if (libId === 'lib-movies' && !hasSeasons && !hasEpisodes) return 'movie';

  if (hasSeasons || hasEpisodes || /SERIES|SHOW/.test(kind) || id.startsWith('series-') || kind.includes('ANIME')) {
    return 'series';
  }
  return 'movie';
}

function buildFallbackEpisodes(id: string, title: string): ContentEpisodeLike[] {
  return [
    { id: `${id}-s1e1`, episodeNumber: 1, title: `${title}: Pilot`, durationLabel: '24m' },
    { id: `${id}-s1e2`, episodeNumber: 2, title: `${title}: Rising Signal`, durationLabel: '24m' },
    { id: `${id}-s1e3`, episodeNumber: 3, title: `${title}: Final Act`, durationLabel: '26m' },
  ];
}

function buildFallbackSchedule(title: string): ContentLiveScheduleEntry[] {
  return [
    { timeLabel: 'LIVE NOW', title },
    { timeLabel: 'UP NEXT', title: `${title} — Studio Analysis & Replay` },
  ];
}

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
    return {
      id,
      title: String(entry['title'] ?? 'Untitled'),
      kind: typeof entry['kind'] === 'string' ? entry['kind'] : undefined,
      year: typeof entry['year'] === 'number' || typeof entry['year'] === 'string' ? entry['year'] : null,
      rating: typeof entry['rating'] === 'string' ? entry['rating'] : undefined,
      durationLabel: formatDurationLabel(entry),
      posterUrl: art,
      backdropUrl: art,
    };
  });

  const lead = collectionItems[0];
  return {
    id: library.id,
    title: library.name,
    contentKind: 'collection',
    synopsis: `Browse all ${collectionItems.length} titles in ${library.name}. Select any title card to open its full details page or press Play Featured Title to start watching immediately.`,
    posterUrl: lead?.posterUrl,
    backdropUrl: lead?.backdropUrl,
    genres: [library.name],
    breadcrumbs: [
      { label: 'Home', path: '/' },
      { label: 'Libraries', path: '/libraries' },
      { label: library.name },
    ],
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
  const libCrumb = LIBRARY_CRUMB_LABELS[libId];

  const middleCrumb: ContentBreadcrumb = contentKind === 'live'
    ? { label: 'Live TV', path: '/live-tv' }
    : libCrumb
      ? { label: libCrumb, path: `/libraries/${libId}` }
      : { label: 'Browse', path: '/browse' };

  const breadcrumbs: ReadonlyArray<ContentBreadcrumb> =
    Array.isArray(raw.breadcrumbs) && raw.breadcrumbs.length > 0
      ? raw.breadcrumbs
      : [{ label: 'Home', path: '/' }, middleCrumb, { label: title }];

  const base: ContentDetailsItem = {
    ...raw,
    contentKind,
    breadcrumbs,
    inWatchlist,
    ...(resolvedArt ? { posterUrl: resolvedArt, backdropUrl: resolvedArt } : {}),
  };

  if (contentKind === 'series') {
    const seasons = Array.isArray(raw.seasons) && raw.seasons.length > 0 ? raw.seasons : [{ id: 's1', title: 'Season 1' }];
    const episodes = Array.isArray(raw.episodes) && raw.episodes.length > 0 ? raw.episodes : buildFallbackEpisodes(id, title);
    return { ...base, seasons, activeSeasonId: raw.activeSeasonId ?? seasons[0]?.id ?? 's1', episodes };
  }

  if (contentKind === 'live') {
    const liveSchedule = Array.isArray(raw.liveSchedule) && raw.liveSchedule.length > 0 ? raw.liveSchedule : buildFallbackSchedule(title);
    return { ...base, liveChannelName: raw.liveChannelName || 'OpenClient Live', liveSchedule };
  }

  return base;
}

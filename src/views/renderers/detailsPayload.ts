import type {
  ContentDetailsItem,
  ContentEpisodeLike,
} from 'shared-browser-client-components';

type ContentDetailsKind = NonNullable<ContentDetailsItem['contentKind']>;
type ContentBreadcrumb = NonNullable<ContentDetailsItem['breadcrumbs']>[number];
type ContentLiveScheduleEntry = NonNullable<ContentDetailsItem['liveSchedule']>[number];

function inferDetailsKind(raw: ContentDetailsItem): ContentDetailsKind {
  if (raw.contentKind) return raw.contentKind;
  if (Array.isArray(raw.collectionItems)) return 'collection';

  const kind = String(raw.kind ?? '').toUpperCase();
  const id = String(raw.id ?? '');
  if (
    (Array.isArray(raw.seasons) && raw.seasons.length > 0) ||
    (Array.isArray(raw.episodes) && raw.episodes.length > 0) ||
    /SERIES|ANIME|SHOW/.test(kind) ||
    id.startsWith('series-')
  ) {
    return 'series';
  }
  if (Boolean(raw['isLive']) || /LIVE|CHANNEL|BROADCAST/.test(kind)) return 'live';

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

  const breadcrumbs: ReadonlyArray<ContentBreadcrumb> =
    Array.isArray(raw.breadcrumbs) && raw.breadcrumbs.length > 0
      ? raw.breadcrumbs
      : [
          { label: 'Home', path: '/' },
          { label: contentKind === 'live' ? 'Live TV' : 'Browse', path: contentKind === 'live' ? '/live-tv' : '/browse' },
          { label: title },
        ];

  const base: ContentDetailsItem = {
    ...raw,
    contentKind,
    breadcrumbs,
    inWatchlist,
    ...(resolvedArt ? { posterUrl: resolvedArt, backdropUrl: resolvedArt } : {}),
  };

  if (contentKind === 'series') {
    const seasons = Array.isArray(raw.seasons) && raw.seasons.length > 0
      ? raw.seasons
      : [{ id: 's1', title: 'Season 1' }];
    const episodes = Array.isArray(raw.episodes) && raw.episodes.length > 0
      ? raw.episodes
      : buildFallbackEpisodes(id, title);
    return { ...base, seasons, activeSeasonId: raw.activeSeasonId ?? seasons[0]?.id ?? 's1', episodes };
  }

  if (contentKind === 'live') {
    const liveSchedule = Array.isArray(raw.liveSchedule) && raw.liveSchedule.length > 0
      ? raw.liveSchedule
      : buildFallbackSchedule(title);
    return { ...base, liveChannelName: raw.liveChannelName || 'OpenClient Live', liveSchedule };
  }

  return base;
}

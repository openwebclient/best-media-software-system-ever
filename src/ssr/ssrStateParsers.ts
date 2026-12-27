import type { HomeFeedResult, MediaItem } from 'shared-browser-client-components';
import type { LibraryRecord, TargetConfig } from '#types';
import { isRecord } from '#utils';

/** Parses an unknown serialized `targetConfig` value into a validated `TargetConfig`. */
export function parseSsrTargetConfig(raw: unknown): TargetConfig | undefined {
  if (!isRecord(raw) || typeof raw['targetId'] !== 'string') return undefined;
  const displayName = typeof raw['displayName'] === 'string' ? raw['displayName'] : raw['targetId'];
  const authMode = typeof raw['authMode'] === 'string' ? raw['authMode'] : undefined;
  const featureFlags = isRecord(raw['featureFlags']) ? raw['featureFlags'] : undefined;
  return {
    targetId: raw['targetId'],
    displayName,
    ...(authMode !== undefined ? { authMode } : {}),
    ...(featureFlags !== undefined ? { featureFlags } : {}),
  };
}

/** Parses an unknown serialized `libraries` array into validated `LibraryRecord` objects. */
export function parseSsrLibraries(raw: unknown): LibraryRecord[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const libs: LibraryRecord[] = [];
  for (const entry of raw) {
    if (isRecord(entry) && typeof entry['id'] === 'string' && typeof entry['name'] === 'string') {
      libs.push({ id: entry['id'], name: entry['name'], kind: typeof entry['kind'] === 'string' ? entry['kind'] : 'mixed' });
    }
  }
  return libs;
}

/** Coerces a plain object from SSR state JSON into a strict `MediaItem`, or returns `null`. */
export function toSsrMediaItem(raw: unknown): MediaItem | null {
  if (!isRecord(raw) || typeof raw['id'] !== 'string') return null;
  return {
    ...raw,
    id: raw['id'],
    title: typeof raw['title'] === 'string' ? raw['title'] : raw['id'],
    kind: typeof raw['kind'] === 'string' ? raw['kind'] : 'MOVIE',
    libraryId: typeof raw['libraryId'] === 'string' ? raw['libraryId'] : null,
    synopsis: typeof raw['synopsis'] === 'string' ? raw['synopsis'] : '',
    rating: typeof raw['rating'] === 'string' ? raw['rating'] : 'NR',
    year: typeof raw['year'] === 'number' ? raw['year'] : null,
    genres: Array.isArray(raw['genres']) ? raw['genres'].filter((g): g is string => typeof g === 'string') : [],
    durationSec: typeof raw['durationSec'] === 'number' ? raw['durationSec'] : 0,
    durationLabel: typeof raw['durationLabel'] === 'string' ? raw['durationLabel'] : '',
    resumeSec: typeof raw['resumeSec'] === 'number' ? raw['resumeSec'] : 0,
    isLive: Boolean(raw['isLive']),
    played: Boolean(raw['played']),
    isFavorite: Boolean(raw['isFavorite']),
    communityRating: typeof raw['communityRating'] === 'number' ? raw['communityRating'] : null,
    skipSegments: Array.isArray(raw['skipSegments']) ? raw['skipSegments'] : [],
    seasons: Array.isArray(raw['seasons']) ? raw['seasons'] : [],
    episodes: Array.isArray(raw['episodes']) ? raw['episodes'] : [],
    tracks: Array.isArray(raw['tracks']) ? raw['tracks'] : [],
    artist: typeof raw['artist'] === 'string' ? raw['artist'] : null,
    album: typeof raw['album'] === 'string' ? raw['album'] : null,
  };
}

/** Parses serialized SSR catalog rails and resolves items through `toSsrMediaItem`. */
export function parseSsrRails(raw: unknown): HomeFeedResult['rails'] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: HomeFeedResult['rails'] = [];
  for (const r of raw) {
    if (!isRecord(r)) continue;
    const rawItems = Array.isArray(r['items']) ? r['items'] : [];
    const items = rawItems.map(toSsrMediaItem).filter((x): x is MediaItem => x !== null);
    out.push({ id: typeof r['id'] === 'string' ? r['id'] : 'rail', title: typeof r['title'] === 'string' ? r['title'] : '', items });
  }
  return out;
}

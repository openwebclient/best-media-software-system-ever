import type { HomeFeedResult, MediaItem } from '@openwebclient/backend-contract';
import type { LibraryRecord, TargetConfig } from '#types';
import { isRecord, pickStrings, readOptString } from '#utils';

/** Parses an unknown serialized `targetConfig` value into a validated `TargetConfig`. */
export const parseSsrTargetConfig = (raw: unknown): TargetConfig | undefined => {
  const targetId = readOptString(raw, 'targetId');
  if (!isRecord(raw) || !targetId) return undefined;
  const featureFlags = isRecord(raw['featureFlags']) ? raw['featureFlags'] : undefined;
  return {
    targetId,
    displayName: readOptString(raw, 'displayName') ?? targetId,
    ...pickStrings(raw, ['authMode']),
    ...(featureFlags !== undefined ? { featureFlags } : {}),
  };
};

/** Parses an unknown serialized `libraries` array into validated `LibraryRecord` objects. */
export const parseSsrLibraries = (raw: unknown): LibraryRecord[] | undefined => {
  if (!Array.isArray(raw)) return undefined;
  return raw.flatMap((entry) =>
    isRecord(entry) && typeof entry['id'] === 'string' && typeof entry['name'] === 'string'
      ? [{ id: entry['id'], name: entry['name'], kind: typeof entry['kind'] === 'string' ? entry['kind'] : 'mixed' }]
      : [],
  );
};

/** Coerces a plain object from SSR state JSON into a strict `MediaItem`, or returns `null`. */
export const toSsrMediaItem = (raw: unknown): MediaItem | null => {
  if (!isRecord(raw) || typeof raw['id'] !== 'string') return null;
  const s = (k: string, fb = ''): string => (typeof raw[k] === 'string' ? raw[k] : fb);
  const sn = (k: string): string | null => (typeof raw[k] === 'string' ? raw[k] : null);
  const n = <T extends number | null>(k: string, fb: T): number | T => (typeof raw[k] === 'number' ? raw[k] : fb);

  return {
    ...raw,
    id: raw['id'],
    title: s('title', raw['id']),
    kind: s('kind', 'MOVIE'),
    libraryId: sn('libraryId'),
    synopsis: s('synopsis'),
    rating: s('rating', 'NR'),
    year: n('year', null),
    genres: Array.isArray(raw['genres']) ? raw['genres'].filter((g): g is string => typeof g === 'string') : [],
    durationSec: n('durationSec', 0),
    durationLabel: s('durationLabel'),
    resumeSec: n('resumeSec', 0),
    isLive: Boolean(raw['isLive']),
    played: Boolean(raw['played']),
    isFavorite: Boolean(raw['isFavorite']),
    communityRating: n('communityRating', null),
    skipSegments: Array.isArray(raw['skipSegments']) ? raw['skipSegments'] : [],
    seasons: Array.isArray(raw['seasons']) ? raw['seasons'] : [],
    episodes: Array.isArray(raw['episodes']) ? raw['episodes'] : [],
    tracks: Array.isArray(raw['tracks']) ? raw['tracks'] : [],
    artist: sn('artist'),
    album: sn('album'),
  };
};

/** Parses serialized SSR catalog rails and resolves items through `toSsrMediaItem`. */
export const parseSsrRails = (raw: unknown): HomeFeedResult['rails'] | undefined => {
  if (!Array.isArray(raw)) return undefined;
  return raw.flatMap((r) => {
    if (!isRecord(r)) return [];
    const items = (Array.isArray(r['items']) ? r['items'] : []).map(toSsrMediaItem).filter((x): x is MediaItem => x !== null);
    return [{ id: typeof r['id'] === 'string' ? r['id'] : 'rail', title: typeof r['title'] === 'string' ? r['title'] : '', items }];
  });
};

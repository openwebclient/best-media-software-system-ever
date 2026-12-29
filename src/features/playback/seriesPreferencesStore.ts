import type { SeriesPlaybackPreference, SeriesPreferencesStore, SeriesPreferencesStoreOptions } from './types.ts';
import { isRecord, pickStrings, readOptNumber, readOptString, safeJsonParse } from '#utils';

export type {
  JellyfinPreferenceSyncOptions, PreferenceFetchLike, PreferenceStorageLike,
  SeriesPlaybackPreference, SeriesPreferencesStore, SeriesPreferencesStoreOptions,
} from './types.ts';

const KEY = 'openclient:series-playback-prefs:v1', PREF_ID = 'openclient-series-prefs';
const clampRate = (r: unknown): number | undefined =>
  typeof r === 'number' && Number.isFinite(r) ? Math.max(0.25, Math.min(4, Number(r.toFixed(2)))) : undefined;

const toSeriesPreference = (id: string, raw: unknown): SeriesPlaybackPreference | null => {
  if (!isRecord(raw)) return null;
  const sec = raw['secondarySubtitleLanguage'];
  const secondary = sec === null ? null : (typeof sec === 'string' ? sec : undefined);
  return {
    seriesId: readOptString(raw, 'seriesId') || id,
    ...pickStrings(raw, ['audioLanguage', 'subtitleLanguage']),
    ...(secondary !== undefined ? { secondarySubtitleLanguage: secondary } : {}),
    subtitleOffsetMs: readOptNumber(raw, 'subtitleOffsetMs') ?? 0,
    playbackRate: clampRate(raw['playbackRate']) ?? 1,
    updatedAt: readOptString(raw, 'updatedAt') ?? new Date().toISOString(),
  };
};

/** Creates a per-series playback preference store persisted locally and synced to Jellyfin 10.10+. */
export const createSeriesPreferencesStore = (options: SeriesPreferencesStoreOptions = {}): SeriesPreferencesStore => {
  const storageKey = options.storageKey ?? KEY, storage = options.storage ?? null, sync = options.jellyfinSync ?? null;
  const prefs = new Map<string, SeriesPlaybackPreference>();

  if (storage) {
    try {
      const raw = storage.getItem(storageKey), parsed = raw ? safeJsonParse(raw) : null;
      if (isRecord(parsed)) {
        for (const [id, e] of Object.entries(parsed)) { const p = toSeriesPreference(id, e); if (p) prefs.set(id, p); }
      }
    } catch (err: unknown) { console.warn?.(err); }
  }

  const persist = (): void => { if (storage) storage.setItem(storageKey, JSON.stringify(Object.fromEntries(prefs.entries()))); };
  const prefId = sync?.displayPreferencesId ?? PREF_ID, clientName = sync?.clientName ?? 'openclient';

  const reqJf = async (method: 'GET' | 'POST', body?: unknown) => {
    const fetchFn = sync?.fetchImpl ?? (typeof fetch === 'function' ? fetch : null);
    if (!sync || !fetchFn) return null;
    const url = `${sync.serverUrl.replace(/\/+$/, '')}/DisplayPreferences/${encodeURIComponent(prefId)}?userId=${encodeURIComponent(sync.userId)}&client=${encodeURIComponent(clientName)}`;
    return fetchFn(url, {
      method,
      headers: { 'content-type': 'application/json', authorization: `MediaBrowser Token="${sync.accessToken}"` },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  };

  return {
    getPreference: (id: string) => prefs.get(id) ?? null,
    listPreferences: () => [...prefs.values()],
    async savePreference(seriesId: string, patch: Partial<Omit<SeriesPlaybackPreference, 'seriesId' | 'updatedAt'>>): Promise<SeriesPlaybackPreference> {
      const p = prefs.get(seriesId);
      const next = toSeriesPreference(seriesId, {
        ...p, ...patch, seriesId,
        playbackRate: clampRate(patch.playbackRate) ?? p?.playbackRate ?? 1,
        updatedAt: new Date().toISOString(),
      });
      if (!next) throw new TypeError('Invalid preference');
      prefs.set(seriesId, next);
      persist();

      if (sync) {
        const CustomPrefs: Record<string, string> = {};
        for (const [id, val] of prefs.entries()) CustomPrefs[`series:${id}`] = JSON.stringify(val);
        await reqJf('POST', { Id: prefId, Client: clientName, CustomPrefs });
      }
      return next;
    },
    async hydrateFromJellyfin(): Promise<number> {
      const res = await reqJf('GET');
      if (!res?.ok) return 0;

      const body: unknown = await res.json();
      const customPrefs = isRecord(body) && isRecord(body['CustomPrefs']) ? body['CustomPrefs'] : {};
      let n = 0;

      for (const [k, raw] of Object.entries(customPrefs)) {
        if (!k.startsWith('series:') || typeof raw !== 'string') continue;
        const pref = toSeriesPreference(k.slice(7), safeJsonParse(raw));
        if (pref) { prefs.set(pref.seriesId, pref); n += 1; }
      }

      persist();
      return n;
    },
  };
};

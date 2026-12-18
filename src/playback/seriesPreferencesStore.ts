import type { SeriesPlaybackPreference, SeriesPreferencesStore, SeriesPreferencesStoreOptions } from './types.ts';

export type {
  JellyfinPreferenceSyncOptions, PreferenceFetchLike, PreferenceStorageLike,
  SeriesPlaybackPreference, SeriesPreferencesStore, SeriesPreferencesStoreOptions,
} from './types.ts';

const KEY = 'openclient:series-playback-prefs:v1';
const PREF_ID = 'openclient-series-prefs';
const clampRate = (r: number | undefined): number | undefined =>
  typeof r === 'number' && Number.isFinite(r) ? Math.max(0.25, Math.min(4, Number(r.toFixed(2)))) : undefined;

/** Creates a per-series playback preference store persisted locally and synced to Jellyfin 10.10+. */
export function createSeriesPreferencesStore(options: SeriesPreferencesStoreOptions = {}): SeriesPreferencesStore {
  const storageKey = options.storageKey ?? KEY, storage = options.storage ?? null, sync = options.jellyfinSync ?? null;
  const prefs = new Map<string, SeriesPlaybackPreference>();

  if (storage) {
    try {
      const raw = storage.getItem(storageKey);
      if (raw) for (const [id, e] of Object.entries(JSON.parse(raw) as Record<string, SeriesPlaybackPreference>)) if (e && typeof e === 'object') prefs.set(id, Object.freeze({ ...e, seriesId: id }));
    } catch { /* ignore corrupt cache */ }
  }

  const persist = (): void => { if (storage) storage.setItem(storageKey, JSON.stringify(Object.fromEntries(prefs.entries()))); };

  async function reqJf(method: 'GET' | 'POST', body?: unknown) {
    const fetchFn = sync?.fetchImpl ?? (typeof fetch === 'function' ? fetch : null);
    if (!sync || !fetchFn) return null;

    const id = encodeURIComponent(sync.displayPreferencesId ?? PREF_ID), cl = encodeURIComponent(sync.clientName ?? 'openclient');
    const url = `${sync.serverUrl.replace(/\/+$/, '')}/DisplayPreferences/${id}?userId=${encodeURIComponent(sync.userId)}&client=${cl}`;
    return fetchFn(url, {
      method,
      headers: { 'content-type': 'application/json', authorization: `MediaBrowser Token="${sync.accessToken}"` },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  }

  return Object.freeze({
    getPreference: (id: string) => prefs.get(id) ?? null,
    listPreferences: () => Object.freeze([...prefs.values()]),
    async savePreference(seriesId: string, patch: Partial<Omit<SeriesPlaybackPreference, 'seriesId' | 'updatedAt'>>): Promise<SeriesPlaybackPreference> {
      const p = prefs.get(seriesId);
      const next: SeriesPlaybackPreference = Object.freeze({
        seriesId, audioLanguage: patch.audioLanguage ?? p?.audioLanguage, subtitleLanguage: patch.subtitleLanguage ?? p?.subtitleLanguage,
        secondarySubtitleLanguage: patch.secondarySubtitleLanguage !== undefined ? patch.secondarySubtitleLanguage : p?.secondarySubtitleLanguage,
        subtitleOffsetMs: patch.subtitleOffsetMs ?? p?.subtitleOffsetMs ?? 0,
        playbackRate: clampRate(patch.playbackRate) ?? p?.playbackRate ?? 1, updatedAt: new Date().toISOString(),
      });

      prefs.set(seriesId, next); persist();
      if (sync) {
        const CustomPrefs: Record<string, string> = {};
        for (const [id, val] of prefs.entries()) CustomPrefs[`series:${id}`] = JSON.stringify(val);
        await reqJf('POST', { Id: sync.displayPreferencesId ?? PREF_ID, Client: sync.clientName ?? 'openclient', CustomPrefs });
      }
      return next;
    },
    async hydrateFromJellyfin(): Promise<number> {
      const res = await reqJf('GET');
      if (!res?.ok) return 0;

      const body = (await res.json()) as { CustomPrefs?: Record<string, string> };
      let n = 0;

      for (const [k, raw] of Object.entries(body?.CustomPrefs ?? {})) {
        if (!k.startsWith('series:')) continue;
        try {
          const parsed = JSON.parse(raw) as SeriesPlaybackPreference;
          const id = parsed.seriesId || k.slice(7);
          prefs.set(id, Object.freeze({ ...parsed, seriesId: id })); n += 1;
        } catch { /* skip malformed entry */ }
      }

      persist();
      return n;
    },
  });
}

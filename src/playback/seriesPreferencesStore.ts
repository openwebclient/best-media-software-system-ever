import type {
  JellyfinPreferenceSyncOptions,
  SeriesPlaybackPreference,
  SeriesPreferencesStore,
  SeriesPreferencesStoreOptions,
} from './types.ts';

export type {
  JellyfinPreferenceSyncOptions, PreferenceFetchLike, PreferenceStorageLike,
  SeriesPlaybackPreference, SeriesPreferencesStore, SeriesPreferencesStoreOptions,
} from './types.ts';

const DEFAULT_STORAGE_KEY = 'openclient:series-playback-prefs:v1';
const DEFAULT_DISPLAY_PREFS_ID = 'openclient-series-prefs';
const MIN_PLAYBACK_RATE = 0.25;
const MAX_PLAYBACK_RATE = 4.0;

function clampPlaybackRate(rate: number | undefined): number | undefined {
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return undefined;

  return Math.max(MIN_PLAYBACK_RATE, Math.min(MAX_PLAYBACK_RATE, Number(rate.toFixed(2))));
}

function buildJellyfinPrefsUrl(sync: JellyfinPreferenceSyncOptions): string {
  const base = sync.serverUrl.replace(/\/+$/, '');
  const id = encodeURIComponent(sync.displayPreferencesId ?? DEFAULT_DISPLAY_PREFS_ID);
  const userId = encodeURIComponent(sync.userId);
  const client = encodeURIComponent(sync.clientName ?? 'openclient');

  return `${base}/DisplayPreferences/${id}?userId=${userId}&client=${client}`;
}

function buildJellyfinHeaders(sync: JellyfinPreferenceSyncOptions): Record<string, string> {
  return {
    'content-type': 'application/json',
    authorization: `MediaBrowser Token="${sync.accessToken}"`,
  };
}

/** Creates a per-series playback preference store persisted locally and synced to Jellyfin 10.10+. */
export function createSeriesPreferencesStore(
  options: SeriesPreferencesStoreOptions = {},
): SeriesPreferencesStore {
  const storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
  const storage = options.storage ?? null;
  const jellyfinSync = options.jellyfinSync ?? null;
  const prefs = new Map<string, SeriesPlaybackPreference>();

  if (storage) {
    try {
      const raw = storage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, SeriesPlaybackPreference>;
        for (const [id, entry] of Object.entries(parsed)) {
          if (entry && typeof entry === 'object') prefs.set(id, Object.freeze({ ...entry, seriesId: id }));
        }
      }
    } catch {
      // Ignore corrupt local cache and start cleanly
    }
  }

  function persistLocal(): void {
    if (!storage) return;

    const record: Record<string, SeriesPlaybackPreference> = {};
    for (const [id, val] of prefs.entries()) record[id] = val;
    storage.setItem(storageKey, JSON.stringify(record));
  }

  async function pushToJellyfin(): Promise<void> {
    if (!jellyfinSync) return;

    const fetchFn = jellyfinSync.fetchImpl ?? (typeof fetch === 'function' ? fetch : null);
    if (!fetchFn) return;

    const customPrefs: Record<string, string> = {};
    for (const [id, val] of prefs.entries()) customPrefs[`series:${id}`] = JSON.stringify(val);

    await fetchFn(buildJellyfinPrefsUrl(jellyfinSync), {
      method: 'POST',
      headers: buildJellyfinHeaders(jellyfinSync),
      body: JSON.stringify({
        Id: jellyfinSync.displayPreferencesId ?? DEFAULT_DISPLAY_PREFS_ID,
        Client: jellyfinSync.clientName ?? 'openclient',
        CustomPrefs: customPrefs,
      }),
    });
  }

  return Object.freeze({
    getPreference: (seriesId: string) => prefs.get(seriesId) ?? null,
    listPreferences: () => Object.freeze([...prefs.values()]),
    async savePreference(
      seriesId: string,
      patch: Partial<Omit<SeriesPlaybackPreference, 'seriesId' | 'updatedAt'>>,
    ): Promise<SeriesPlaybackPreference> {
      const prev = prefs.get(seriesId);
      const next: SeriesPlaybackPreference = Object.freeze({
        seriesId,
        audioLanguage: patch.audioLanguage ?? prev?.audioLanguage,
        subtitleLanguage: patch.subtitleLanguage ?? prev?.subtitleLanguage,
        secondarySubtitleLanguage:
          patch.secondarySubtitleLanguage !== undefined
            ? patch.secondarySubtitleLanguage
            : prev?.secondarySubtitleLanguage,
        subtitleOffsetMs: patch.subtitleOffsetMs ?? prev?.subtitleOffsetMs ?? 0,
        playbackRate: clampPlaybackRate(patch.playbackRate) ?? prev?.playbackRate ?? 1.0,
        updatedAt: new Date().toISOString(),
      });

      prefs.set(seriesId, next);
      persistLocal();
      await pushToJellyfin();
      return next;
    },
    async hydrateFromJellyfin(): Promise<number> {
      if (!jellyfinSync) return 0;

      const fetchFn = jellyfinSync.fetchImpl ?? (typeof fetch === 'function' ? fetch : null);
      if (!fetchFn) return 0;

      const res = await fetchFn(buildJellyfinPrefsUrl(jellyfinSync), {
        method: 'GET',
        headers: buildJellyfinHeaders(jellyfinSync),
      });
      if (!res.ok) return 0;

      const body = (await res.json()) as { CustomPrefs?: Record<string, string> };
      let hydrated = 0;

      for (const [key, serialized] of Object.entries(body?.CustomPrefs ?? {})) {
        if (!key.startsWith('series:')) continue;
        try {
          const parsed = JSON.parse(serialized) as SeriesPlaybackPreference;
          const id = parsed.seriesId || key.slice('series:'.length);
          prefs.set(id, Object.freeze({ ...parsed, seriesId: id }));
          hydrated += 1;
        } catch {
          // Skip malformed entries without failing hydration
        }
      }

      persistLocal();
      return hydrated;
    },
  });
}

import type {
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

function clampRate(rate: number | undefined): number | undefined {
  return typeof rate === 'number' && Number.isFinite(rate)
    ? Math.max(0.25, Math.min(4.0, Number(rate.toFixed(2))))
    : undefined;
}

/** Creates a per-series playback preference store persisted locally and synced to Jellyfin 10.10+. */
export function createSeriesPreferencesStore(
  options: SeriesPreferencesStoreOptions = {},
): SeriesPreferencesStore {
  const storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
  const storage = options.storage ?? null;
  const sync = options.jellyfinSync ?? null;
  const prefs = new Map<string, SeriesPlaybackPreference>();

  if (storage) {
    try {
      const raw = storage.getItem(storageKey);
      if (raw) {
        for (const [id, entry] of Object.entries(JSON.parse(raw) as Record<string, SeriesPlaybackPreference>)) {
          if (entry && typeof entry === 'object') prefs.set(id, Object.freeze({ ...entry, seriesId: id }));
        }
      }
    } catch {
      // Ignore corrupt local cache and start cleanly
    }
  }

  function persistLocal(): void {
    if (!storage) return;
    storage.setItem(storageKey, JSON.stringify(Object.fromEntries(prefs.entries())));
  }

  async function requestJellyfin(method: 'GET' | 'POST', body?: unknown) {
    if (!sync) return null;
    const fetchFn = sync.fetchImpl ?? (typeof fetch === 'function' ? fetch : null);
    if (!fetchFn) return null;

    const id = encodeURIComponent(sync.displayPreferencesId ?? DEFAULT_DISPLAY_PREFS_ID);
    const client = encodeURIComponent(sync.clientName ?? 'openclient');
    const url = `${sync.serverUrl.replace(/\/+$/, '')}/DisplayPreferences/${id}?userId=${encodeURIComponent(sync.userId)}&client=${client}`;

    return fetchFn(url, {
      method,
      headers: {
        'content-type': 'application/json',
        authorization: `MediaBrowser Token="${sync.accessToken}"`,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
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
        playbackRate: clampRate(patch.playbackRate) ?? prev?.playbackRate ?? 1.0,
        updatedAt: new Date().toISOString(),
      });

      prefs.set(seriesId, next);
      persistLocal();

      if (sync) {
        const customPrefs: Record<string, string> = {};
        for (const [id, val] of prefs.entries()) customPrefs[`series:${id}`] = JSON.stringify(val);
        await requestJellyfin('POST', {
          Id: sync.displayPreferencesId ?? DEFAULT_DISPLAY_PREFS_ID,
          Client: sync.clientName ?? 'openclient',
          CustomPrefs: customPrefs,
        });
      }
      return next;
    },
    async hydrateFromJellyfin(): Promise<number> {
      const res = await requestJellyfin('GET');
      if (!res?.ok) return 0;

      const body = (await res.json()) as { CustomPrefs?: Record<string, string> };
      let hydrated = 0;

      for (const [key, serialized] of Object.entries(body?.CustomPrefs ?? {})) {
        if (!key.startsWith('series:')) continue;
        try {
          const parsed = JSON.parse(serialized) as SeriesPlaybackPreference;
          const id = parsed.seriesId || key.slice(7);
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

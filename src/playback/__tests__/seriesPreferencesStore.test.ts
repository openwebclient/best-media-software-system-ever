import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createSeriesPreferencesStore, type PreferenceStorageLike } from '../seriesPreferencesStore.ts';

describe('seriesPreferencesStore', () => {
  it('should persist per-series audio, subtitle, offset, and clamped playback speed locally and sync to Jellyfin', async () => {
    const mem = new Map<string, string>();
    const storage: PreferenceStorageLike = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => { mem.set(k, v); },
    };
    const posted: Array<{ url: string; body: string }> = [];

    const store = createSeriesPreferencesStore({
      storage,
      jellyfinSync: {
        serverUrl: 'https://jf.example.com/',
        userId: 'u-1',
        accessToken: 'tok-99',
        fetchImpl: async (url, init) => {
          if (init?.method === 'POST') {
            posted.push({ url, body: init.body ?? '' });
            return { ok: true, status: 204, json: async () => ({}) };
          }
          return {
            ok: true,
            status: 200,
            json: async () => ({
              CustomPrefs: {
                'series:anime-2': JSON.stringify({
                  seriesId: 'anime-2',
                  audioLanguage: 'ja',
                  subtitleLanguage: 'en',
                  playbackRate: 1.25,
                  updatedAt: '2026-12-17T00:00:00.000Z',
                }),
              },
            }),
          };
        },
      },
    });

    const saved = await store.savePreference('anime-1', {
      audioLanguage: 'ja',
      subtitleLanguage: 'en-signs',
      secondarySubtitleLanguage: 'ja',
      subtitleOffsetMs: -150,
      playbackRate: 9.9,
    });

    assert.equal(saved.playbackRate, 4.0);
    assert.equal(saved.subtitleOffsetMs, -150);
    assert.equal(posted.length, 1);
    assert.ok(posted[0]?.url.includes('/DisplayPreferences/openclient-series-prefs?userId=u-1'));

    const hydratedCount = await store.hydrateFromJellyfin();
    assert.equal(hydratedCount, 1);
    assert.equal(store.getPreference('anime-2')?.playbackRate, 1.25);
    assert.equal(store.listPreferences().length, 2);

    const reloaded = createSeriesPreferencesStore({ storage });
    assert.equal(reloaded.getPreference('anime-1')?.audioLanguage, 'ja');
  });
});

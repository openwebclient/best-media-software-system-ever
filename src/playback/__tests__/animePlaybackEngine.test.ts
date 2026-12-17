import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createJassubSubtitleEngine,
  createSeriesPreferencesStore,
  evaluateMediaSegmentSkip,
  normalizeJellyfinMediaSegments,
  parseStyledSubtitleCues,
  resolveSubtitleFonts,
  resolveTrickplayTile,
  type JassubConstructorLike,
  type PreferenceStorageLike,
} from '../index.ts';

const SAMPLE_EN_ASS = [
  '[Script Info]',
  'Title: Anime Episode 1',
  '[Events]',
  'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  'Dialogue: 0,0:00:05.00,0:00:08.50,Signs,,0,0,0,,{\\an8\\pos(320,40)}Tokyo Station\\NPlatform 9',
  'Dialogue: 0,0:00:06.00,0:00:09.00,Default,,0,0,0,,{\\i1}Let us begin.{\\i0}',
].join('\n');

const SAMPLE_JA_ASS = [
  '[Events]',
  'Dialogue: 0,0:00:06.00,0:00:09.00,Default,,0,0,0,,始めよう。',
].join('\n');

describe('Anime & Media Playback Engine (JASSUB, Series Preferences, Trickplay & MediaSegments)', () => {
  describe('createJassubSubtitleEngine', () => {
    it('should instantiate an injected WASM JASSUB worker with resolved font attachments, fallback font, and ±ms offset', () => {
      const created: Array<Record<string, unknown>> = [];
      let trackUpdates = 0;
      let destroyed = false;

      const FakeJassub: JassubConstructorLike = class {
        timeOffset?: number;
        constructor(opts: Record<string, unknown>) {
          created.push(opts);
          this.timeOffset = typeof opts['timeOffset'] === 'number' ? opts['timeOffset'] : 0;
        }
        setTrack(): void {
          trackUpdates += 1;
        }
        destroy(): void {
          destroyed = true;
        }
      };

      const engine = createJassubSubtitleEngine({
        jassubConstructor: FakeJassub,
        fontAttachmentUrls: ['/fonts/GandhiSans.ttf', '/fonts/GandhiSans.ttf'],
        fallbackFontUrl: '/fonts/NotoSansCJK.woff2',
        initialOffsetMs: 250,
      });

      assert.equal(engine.engineMode, 'jassub-wasm');
      assert.deepEqual(engine.getResolvedFonts(), ['/fonts/GandhiSans.ttf', '/fonts/NotoSansCJK.woff2']);
      assert.equal(engine.getSyncOffsetMs(), 250);

      engine.setPrimarySubtitleTrack(SAMPLE_EN_ASS, 'English (ASS)');
      assert.equal(created.length, 1);
      assert.equal(created[0]?.['timeOffset'], 0.25);

      engine.setPrimarySubtitleTrack(SAMPLE_EN_ASS, 'English v2');
      assert.equal(trackUpdates, 1);

      assert.equal(engine.setSyncOffsetMs(99_999), 10_000);
      assert.equal(engine.setSyncOffsetMs(-99_999), -10_000);
      assert.equal(engine.setSyncOffsetMs(Number.NaN), 0);

      engine.destroy();
      assert.equal(destroyed, true);
    });

    it('should evaluate styled ASS top-signs, dual subtitles, and ±ms sync offset cleanly in fallback mode', () => {
      const engine = createJassubSubtitleEngine({ initialOffsetMs: 500 });
      assert.equal(engine.engineMode, 'ass-fallback');
      assert.deepEqual(resolveSubtitleFonts([], '/fonts/Fallback.woff2'), ['/fonts/Fallback.woff2']);

      engine.setPrimarySubtitleTrack(SAMPLE_EN_ASS, 'English');
      engine.setSecondarySubtitleTrack(SAMPLE_JA_ASS, 'Japanese');
      assert.deepEqual(engine.getTrackLabels(), { primary: 'English', secondary: 'Japanese' });

      // At t=5.7s with +500ms offset -> shifted=6.2s -> both sign (alignment 8) and dialogue active
      const frame = engine.getActiveCuesAt(5.7);
      assert.equal(frame.primary.length, 2);
      assert.equal(frame.primary[0]?.alignment, 8);
      assert.equal(frame.primary[0]?.text, 'Tokyo Station\nPlatform 9');
      assert.equal(frame.secondary[0]?.text, '始めよう。');

      engine.setSecondarySubtitleTrack(null);
      assert.equal(engine.getActiveCuesAt(5.7).secondary.length, 0);
      assert.equal(parseStyledSubtitleCues('Dialogue: malformed').length, 0);
    });
  });

  describe('createSeriesPreferencesStore', () => {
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

      // Re-instantiate from local storage alone
      const reloaded = createSeriesPreferencesStore({ storage });
      assert.equal(reloaded.getPreference('anime-1')?.audioLanguage, 'ja');
    });
  });

  describe('resolveTrickplayTile & MediaSegments auto-skip', () => {
    it('should compute exact multi-sheet tiled JPEG Trickplay URL and CSS background coordinates', () => {
      const manifest = {
        serverUrl: 'http://localhost:8096/',
        itemId: 'ep-42',
        width: 320,
        height: 180,
        tileWidth: 10,
        tileHeight: 10,
        thumbnailCount: 250,
        intervalMs: 10_000,
        mediaSourceId: 'ms-1',
      };

      // 1,035s / 10s = globalIndex 103 -> sheet 1, tileIndex 3 -> row 0, col 3
      const tile = resolveTrickplayTile(manifest, 1035);
      assert.equal(tile.sheetIndex, 1);
      assert.equal(tile.tileIndex, 3);
      assert.equal(tile.offsetX, 960);
      assert.equal(tile.offsetY, 0);
      assert.equal(tile.backgroundPosition, '-960px -0px');
      assert.equal(tile.backgroundSize, '3200px 1800px');
      assert.equal(tile.spriteUrl, 'http://localhost:8096/Videos/ep-42/Trickplay/320/1.jpg?mediaSourceId=ms-1');

      // Clamps past end of stream cleanly
      const endTile = resolveTrickplayTile(manifest, 99_999);
      assert.equal(endTile.sheetIndex, 2);
      assert.equal(endTile.tileIndex, 49);
    });

    it('should normalize Jellyfin tick segments and enforce one-shot intro/outro auto-skip without rewind loops', () => {
      const segments = normalizeJellyfinMediaSegments([
        { Id: 'outro-1', Type: 'Outro', StartTicks: 13_200_000_000, EndTicks: 14_100_000_000 },
        { Id: 'intro-1', Type: 'Intro', StartTicks: 900_000_000, EndTicks: 1_800_000_000 },
        { Id: 'bad-1', Type: 'Intro', StartTicks: 500, EndTicks: 500 },
      ]);

      assert.equal(segments.length, 2);
      assert.equal(segments[0]?.id, 'intro-1');
      assert.equal(segments[0]?.startSec, 90);
      assert.equal(segments[0]?.endSec, 180);

      const skipped = new Set<string>();
      const firstHit = evaluateMediaSegmentSkip(segments, 95, { autoSkipIntro: true }, skipped);
      assert.equal(firstHit.shouldAutoSkip, true);
      assert.equal(firstHit.targetSeekSec, 180);
      assert.equal(firstHit.buttonLabel, 'Skip Intro');

      // Mark skipped; scrubbing back into intro shows button without re-triggering infinite auto-skip
      skipped.add('intro-1');
      const rewindHit = evaluateMediaSegmentSkip(segments, 100, { autoSkipIntro: true }, skipped);
      assert.equal(rewindHit.shouldAutoSkip, false);
      assert.equal(rewindHit.buttonLabel, 'Skip Intro');

      const outside = evaluateMediaSegmentSkip(segments, 400, { autoSkipIntro: true }, skipped);
      assert.equal(outside.activeSegment, null);
    });
  });
});

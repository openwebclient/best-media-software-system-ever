import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { clampOffsetMs, createJassubSubtitleEngine, parseStyledSubtitleCues, resolveSubtitleFonts } from '../jassubSubtitleEngine.ts';
import type { JassubConstructorLike } from '../types.ts';

const SAMPLE_EN_ASS = [
  '[Script Info]',
  'Title: Anime Episode 1',
  '[Events]',
  'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  'Dialogue: 0,0:00:05.00,0:00:08.50,Signs,,0,0,0,,{\\an8\\pos(320,40)}Tokyo Station\\NPlatform 9',
  'Dialogue: 0,0:00:06.00,0:00:09.00,Default,,0,0,0,,{\\i1}Let us begin.{\\i0}',
].join('\n');

const SAMPLE_JA_ASS = ['[Events]', 'Dialogue: 0,0:00:06.00,0:00:09.00,Default,,0,0,0,,始めよう。'].join('\n');

describe('jassubSubtitleEngine', () => {
  it('should clamp offsets, resolve fonts, and parse ASS Dialogue cues', () => {
    assert.equal(clampOffsetMs(25_000), 10_000);
    assert.equal(clampOffsetMs(-25_000), -10_000);
    assert.ok(resolveSubtitleFonts(['/fonts/A.ttf']).includes('/fonts/NotoSans-Regular.woff2'));
    assert.deepEqual(resolveSubtitleFonts([], '/fonts/Fallback.woff2'), ['/fonts/Fallback.woff2']);
    assert.equal(parseStyledSubtitleCues('Dialogue: malformed').length, 0);

    const cues = parseStyledSubtitleCues('Dialogue: 0,0:00:01.00,0:00:03.50,Sign,,0,0,0,,{\\an8}Opening\\NLine2');
    assert.equal(cues.length, 1);
    assert.equal(cues[0]?.alignment, 8);
    assert.equal(cues[0]?.text, 'Opening\nLine2');
  });

  it('should instantiate injected WASM JASSUB worker with resolved fonts and ±ms offset', () => {
    const created: Array<Record<string, unknown>> = [];
    let trackUpdates = 0;
    let destroyed = false;

    const FakeJassub: JassubConstructorLike = class {
      timeOffset?: number;
      constructor(opts: Record<string, unknown>) {
        created.push(opts);
        this.timeOffset = typeof opts['timeOffset'] === 'number' ? opts['timeOffset'] : 0;
      }
      setTrack(): void { trackUpdates += 1; }
      destroy(): void { destroyed = true; }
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

  it('should evaluate styled ASS top-signs, dual subtitles, and offset compensation in fallback mode', () => {
    const engine = createJassubSubtitleEngine({ initialOffsetMs: 500 });
    assert.equal(engine.engineMode, 'ass-fallback');

    engine.setPrimarySubtitleTrack(SAMPLE_EN_ASS, 'English');
    engine.setSecondarySubtitleTrack(SAMPLE_JA_ASS, 'Japanese');
    assert.deepEqual(engine.getTrackLabels(), { primary: 'English', secondary: 'Japanese' });

    const frame = engine.getActiveCuesAt(5.7);
    assert.equal(frame.primary.length, 2);
    assert.equal(frame.primary[0]?.alignment, 8);
    assert.equal(frame.primary[0]?.text, 'Tokyo Station\nPlatform 9');
    assert.equal(frame.secondary[0]?.text, '始めよう。');

    engine.setSecondarySubtitleTrack(null);
    assert.equal(engine.getActiveCuesAt(5.7).secondary.length, 0);
    engine.destroy();
  });
});

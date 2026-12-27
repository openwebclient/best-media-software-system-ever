import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateMediaSegmentSkip, normalizeJellyfinMediaSegments, resolveTrickplayTile } from '../trickplayAndSegments.ts';

describe('trickplayAndSegments', () => {
  it('should compute multi-sheet tiled JPEG Trickplay URL, CSS coordinates, and end clamping', () => {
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

    const tile = resolveTrickplayTile(manifest, 1035);
    assert.equal(tile.sheetIndex, 1);
    assert.equal(tile.tileIndex, 3);
    assert.equal(tile.offsetX, 960);
    assert.equal(tile.offsetY, 0);
    assert.equal(tile.backgroundPosition, '-960px -0px');
    assert.equal(tile.backgroundSize, '3200px 1800px');
    assert.equal(tile.spriteUrl, 'http://localhost:8096/Videos/ep-42/Trickplay/320/1.jpg?mediaSourceId=ms-1');

    const endTile = resolveTrickplayTile(manifest, 99_999);
    assert.equal(endTile.sheetIndex, 2);
    assert.equal(endTile.tileIndex, 49);
  });

  it('should normalize tick-based MediaSegments and enforce one-shot intro/outro auto-skip without rewind loops', () => {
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

    skipped.add('intro-1');
    const rewindHit = evaluateMediaSegmentSkip(segments, 100, { autoSkipIntro: true }, skipped);
    assert.equal(rewindHit.shouldAutoSkip, false);
    assert.equal(rewindHit.buttonLabel, 'Skip Intro');

    const outside = evaluateMediaSegmentSkip(segments, 400, { autoSkipIntro: true }, skipped);
    assert.equal(outside.activeSegment, null);
  });
});

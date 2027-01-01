import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_MUSIC_LABELS, MUSIC_LABEL_KEY, isMusicLabelKey, resolveMusicLabel } from '../musicCopy.ts';

describe('src/routes/music/musicCopy', () => {
  it('validates music label keys and provides non-empty defaults', () => {
    for (const key of Object.values(MUSIC_LABEL_KEY)) {
      assert.equal(isMusicLabelKey(key), true);
      assert.ok(DEFAULT_MUSIC_LABELS[key].length > 0);
    }
    assert.equal(isMusicLabelKey('music.unknown'), false);
    assert.equal(isMusicLabelKey(null), false);
  });

  it('supports translator overrides with English fallback', () => {
    assert.equal(resolveMusicLabel(MUSIC_LABEL_KEY.TRACK_1_TITLE), 'Main Overture');
    assert.equal(resolveMusicLabel(MUSIC_LABEL_KEY.TRACK_2_TITLE, () => 'Horizonte Nocturno'), 'Horizonte Nocturno');
  });
});

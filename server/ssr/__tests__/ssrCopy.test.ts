import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_SSR_LABELS, SSR_LABEL_KEY, isSsrLabelKey, resolveSsrLabel } from '../ssrCopy.ts';

describe('server/ssr/ssrCopy', () => {
  it('validates SSR label keys and provides non-empty defaults', () => {
    for (const key of Object.values(SSR_LABEL_KEY)) {
      assert.equal(isSsrLabelKey(key), true);
      assert.ok(DEFAULT_SSR_LABELS[key].length > 0);
    }
    assert.equal(isSsrLabelKey('ssr.invalid'), false);
    assert.equal(isSsrLabelKey(undefined), false);
  });

  it('supports translator overrides with English fallback', () => {
    assert.equal(resolveSsrLabel(SSR_LABEL_KEY.NOT_FOUND), 'Not Found');
    assert.equal(resolveSsrLabel(SSR_LABEL_KEY.ACTION_PLAY, () => 'Reproducir'), 'Reproducir');
  });
});

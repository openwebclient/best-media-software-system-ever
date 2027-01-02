import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { trimEdgeSlashes, trimLeadingSlashes, trimTrailingSlashes } from '../pathSlashes.ts';

describe('pathSlashes', () => {
  it('trims leading, trailing, and edge slashes without stateful regexes', () => {
    assert.equal(trimLeadingSlashes('///media/123'), 'media/123');
    assert.equal(trimLeadingSlashes('media/123'), 'media/123');
    assert.equal(trimTrailingSlashes('https://jf.local///'), 'https://jf.local');
    assert.equal(trimTrailingSlashes('/'), '');
    assert.equal(trimEdgeSlashes('///jellyfin///'), 'jellyfin');
    assert.equal(trimEdgeSlashes('/'), '');
  });
});

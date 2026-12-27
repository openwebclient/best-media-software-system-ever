import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseRequestedTarget } from '../compose-release.ts';

describe('compose-release script', () => {
  it('should default to desktop-web and extract explicit --target flags', () => {
    assert.equal(parseRequestedTarget([]), 'desktop-web');
    assert.equal(parseRequestedTarget(['--target', 'tizen']), 'tizen');
    assert.equal(parseRequestedTarget(['--target']), 'desktop-web');
  });
});

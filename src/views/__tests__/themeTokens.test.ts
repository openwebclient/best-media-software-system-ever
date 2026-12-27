import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { OEM_CANVAS_BACKGROUND_COLOR } from '../themeTokens.ts';

describe('themeTokens', () => {
  it('defines canonical hex color tokens', () => {
    assert.match(OEM_CANVAS_BACKGROUND_COLOR, /^#[0-9a-f]{6}$/i);
  });
});

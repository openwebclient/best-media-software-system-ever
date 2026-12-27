import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BOX_CONTAINMENT_EVAL_EXPRESSION,
  LAYOUT_INSPECTOR_EVAL_EXPRESSION,
  THEME_RESTORE_EVAL_EXPRESSION,
  THEME_TOGGLE_EVAL_EXPRESSION,
} from '../boxContainmentProbe.ts';

describe('boxContainmentProbe expressions', () => {
  it('should export self-executing browser probe scripts for containment, inspector, and theme checks', () => {
    for (const expr of [
      BOX_CONTAINMENT_EVAL_EXPRESSION,
      LAYOUT_INSPECTOR_EVAL_EXPRESSION,
      THEME_TOGGLE_EVAL_EXPRESSION,
      THEME_RESTORE_EVAL_EXPRESSION,
    ]) {
      assert.ok(expr.startsWith('(() =>'));
      assert.ok(expr.includes('JSON.stringify'));
    }
  });
});

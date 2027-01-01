import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SCRIPT_DEFAULTS } from '../scriptDefaults.ts';

describe('scripts/config/scriptDefaults', () => {
  it('exposes frozen canonical script timeout defaults', () => {
    assert.equal(Object.isFrozen(SCRIPT_DEFAULTS), true);
    assert.equal(SCRIPT_DEFAULTS.SMOKE_TIMEOUT_MS, 30_000);
    assert.equal(SCRIPT_DEFAULTS.NAV_TIMEOUT_MS, 20_000);
  });
});

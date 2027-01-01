import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { STORE_ACTIONS, isStoreAction } from '../storeActions.ts';

describe('STORE_ACTIONS', () => {
  it('is frozen and validates all canonical composer store action names', () => {
    assert.equal(Object.isFrozen(STORE_ACTIONS), true);
    for (const action of Object.values(STORE_ACTIONS)) {
      assert.equal(isStoreAction(action), true);
    }
    assert.equal(isStoreAction('UNKNOWN/ACTION'), false);
    assert.equal(isStoreAction(null), false);
  });
});

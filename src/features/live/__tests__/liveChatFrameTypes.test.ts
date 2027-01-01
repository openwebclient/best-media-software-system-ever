import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIVE_CHAT_FRAME_TYPE, isLiveChatFrameType } from '../types.ts';

describe('LIVE_CHAT_FRAME_TYPE', () => {
  it('is frozen and validates all canonical live chat protocol frame types', () => {
    assert.equal(Object.isFrozen(LIVE_CHAT_FRAME_TYPE), true);
    for (const t of Object.values(LIVE_CHAT_FRAME_TYPE)) {
      assert.equal(isLiveChatFrameType(t), true);
    }
    assert.equal(isLiveChatFrameType('ping'), false);
    assert.equal(isLiveChatFrameType(42), false);
  });
});

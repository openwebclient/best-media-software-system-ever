import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  LIVE_CHAT_FRAME_TYPE,
  LIVE_CHAT_ROLE,
  isLiveChatFrameType,
  isLiveChatRole,
} from '../types.ts';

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

describe('LIVE_CHAT_ROLE', () => {
  it('is frozen and validates all canonical live chat participant roles', () => {
    assert.equal(Object.isFrozen(LIVE_CHAT_ROLE), true);
    for (const role of Object.values(LIVE_CHAT_ROLE)) {
      assert.equal(isLiveChatRole(role), true);
    }
    assert.equal(isLiveChatRole('vip'), false);
    assert.equal(isLiveChatRole(undefined), false);
  });
});

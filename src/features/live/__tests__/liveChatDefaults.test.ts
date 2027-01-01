import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LIVE_CHAT_DEFAULTS } from '../liveChatDefaults.ts';

describe('src/features/live/liveChatDefaults', () => {
  it('exposes frozen canonical live chat defaults', () => {
    assert.equal(Object.isFrozen(LIVE_CHAT_DEFAULTS), true);
    assert.equal(LIVE_CHAT_DEFAULTS.CHAT_ROLE, 'viewer');
    assert.equal(LIVE_CHAT_DEFAULTS.USER_ID, 'viewer-local');
    assert.equal(LIVE_CHAT_DEFAULTS.MAX_CHAT_MESSAGES, 150);
    assert.equal(LIVE_CHAT_DEFAULTS.PRESENCE_INTERVAL_MS, 5_000);
  });
});

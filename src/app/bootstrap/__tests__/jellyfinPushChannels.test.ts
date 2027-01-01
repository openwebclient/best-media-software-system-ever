import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  JELLYFIN_PLAYSTATE_COMMAND,
  JELLYFIN_PUSH_CHANNEL,
  isJellyfinPlaystateCommand,
  isJellyfinPushChannel,
} from '../jellyfinPushChannels.ts';

describe('jellyfinPushChannels', () => {
  it('exposes frozen JELLYFIN_PUSH_CHANNEL constants and runtime guard', () => {
    assert.equal(Object.isFrozen(JELLYFIN_PUSH_CHANNEL), true);
    for (const channel of Object.values(JELLYFIN_PUSH_CHANNEL)) {
      assert.equal(isJellyfinPushChannel(channel), true);
    }
    assert.equal(isJellyfinPushChannel('jellyfin:unknown'), false);
    assert.equal(isJellyfinPushChannel(123), false);
  });

  it('exposes frozen JELLYFIN_PLAYSTATE_COMMAND constants and runtime guard', () => {
    assert.equal(Object.isFrozen(JELLYFIN_PLAYSTATE_COMMAND), true);
    for (const command of Object.values(JELLYFIN_PLAYSTATE_COMMAND)) {
      assert.equal(isJellyfinPlaystateCommand(command), true);
    }
    assert.equal(isJellyfinPlaystateCommand('Rewind'), false);
    assert.equal(isJellyfinPlaystateCommand(undefined), false);
  });
});

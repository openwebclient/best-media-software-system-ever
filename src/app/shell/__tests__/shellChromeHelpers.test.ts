import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture } from '#test-fixtures';
import { isPlayheadOnlyTick } from '../shellChromeHelpers.ts';

describe('shellChromeHelpers unit tests', () => {
  it('should detect playhead-only state ticks without triggering full view re-renders', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();
    const s1 = app.store.getState();
    const s2 = { ...s1, playback: { positionSec: 42 } };
    assert.equal(isPlayheadOnlyTick(s1, s2), true);
    assert.equal(isPlayheadOnlyTick(s1, { ...s1, notifications: [] }), false);
  });
});

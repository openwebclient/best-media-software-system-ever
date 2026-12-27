import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture } from '#test-fixtures';
import { isPlayheadOnlyTick, resolveComposerNavActivePath } from '../shellChromeHelpers.ts';

describe('shellChromeHelpers unit tests', () => {
  it('should resolve /library/:id, /details/:id, /player/:id, and /open-media active nav paths accurately', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();

    const libNav = resolveComposerNavActivePath({ path: '/library/lib-movies', params: { id: 'lib-movies' }, query: {}, matched: null }, app, '/');
    assert.equal(libNav.activePath, '/libraries');

    const liveNav = resolveComposerNavActivePath({ path: '/player/ch-101', params: { id: 'ch-101' }, query: {}, matched: null }, app, '/');
    assert.equal(liveNav.activePath, '/live-tv');

    const detailsNav = resolveComposerNavActivePath({ path: '/details/series-002', params: { id: 'series-002' }, query: {}, matched: null }, app, '/');
    assert.equal(detailsNav.activePath, '/browse');

    const legacyWatchNav = resolveComposerNavActivePath({ path: '/watch/feature-001', params: { id: 'feature-001' }, query: {}, matched: null }, app, '/watchlist');
    assert.equal(legacyWatchNav.activePath, '/watchlist');
  });

  it('should detect playhead-only state ticks without triggering full view re-renders', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();
    const s1 = app.store.getState();
    const s2 = { ...s1, playback: { positionSec: 42 } };
    assert.equal(isPlayheadOnlyTick(s1, s2), true);
    assert.equal(isPlayheadOnlyTick(s1, { ...s1, notifications: [] }), false);
  });
});

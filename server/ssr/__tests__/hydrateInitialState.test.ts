import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { selectSelectedItem } from '#selectors';
import { createMediaApp } from '../../../src/app/createMediaApp.ts';
import { assertRecord, createTargetConfigFixture } from '#test-fixtures';
import { applySsrInitialState, readSsrInitialState } from '../../../src/shared/state/ssrHydration.ts';
import { renderSsrRoute } from '../renderSsrRoute.ts';

function extractInitialStateJson(html: string): Record<string, unknown> {
  const match = /window\.__OPENCLIENT_INITIAL_STATE__=([\s\S]*?);<\/script>/.exec(html);
  assert.ok(match?.[1], 'Expected serialized window.__OPENCLIENT_INITIAL_STATE__ script');
  return assertRecord(JSON.parse(match[1]));
}

describe('hydrateInitialState', () => {
  it('should return null for missing or invalid runtime globals', () => {
    assert.equal(readSsrInitialState(null), null);
    assert.equal(readSsrInitialState({}), null);
    assert.equal(readSsrInitialState({ __OPENCLIENT_INITIAL_STATE__: { routePath: 123 } }), null);
  });

  it('should hydrate ReactiveStore from serialized SSR state and handle partial targetConfig safely', async () => {
    const backend = createInMemoryBackendAdapter({ flavor: 'ott' });
    const feed = await backend.catalog.getHomeFeed();
    const targetItem = feed.rails[0]?.items[1] || feed.hero;
    assert.ok(targetItem);

    const ssr = await renderSsrRoute({
      urlPath: `/details/${encodeURIComponent(targetItem.id)}`,
      backend,
      targetConfig: createTargetConfigFixture(),
    });
    const hydratedPayload = readSsrInitialState({ __OPENCLIENT_INITIAL_STATE__: extractInitialStateJson(ssr.html) });
    assert.ok(hydratedPayload);
    assert.equal(hydratedPayload.backendMode, 'ott');
    assert.equal(hydratedPayload.catalog?.selectedItem?.id, targetItem.id);

    const app = createMediaApp({
      ...(hydratedPayload.targetConfig !== undefined ? { targetConfig: hydratedPayload.targetConfig } : {}),
      backend,
      runtimeGlobal: { location: { protocol: 'https:', pathname: `/details/${targetItem.id}` } },
    });
    assert.equal(applySsrInitialState(app.store, hydratedPayload), true);
    assert.equal(selectSelectedItem(app.store.getState())?.['id'], targetItem.id);

    const partial = readSsrInitialState({
      __OPENCLIENT_INITIAL_STATE__: {
        routePath: '/',
        targetConfig: { targetId: 'tv-web', authMode: 'device-code', featureFlags: { upNext: true } },
      },
    });
    assert.ok(partial?.targetConfig);
    assert.equal(partial.backendMode, 'jellyfin');
    assert.equal(partial.targetConfig.displayName, 'tv-web');
    assert.equal(partial.targetConfig.authMode, 'device-code');
    assert.equal(applySsrInitialState(app.store, null), false);
    assert.equal(applySsrInitialState(app.store, partial), false);
  });
});

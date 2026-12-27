import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { APP_ROUTE_METADATA } from '../routeTable.ts';
import {
  clearViewRendererCacheForTests,
  getCachedViewRenderer,
  LAZY_VIEW_LOADERS,
  loadViewRenderer,
  registerEagerViewRenderers,
} from '../lazyRouteLoaders.ts';

describe('lazyRouteLoaders and APP_ROUTE_METADATA', () => {
  afterEach(() => {
    clearViewRendererCacheForTests();
  });

  it('covers every metadata route view with a lazy loader without duplicates', () => {
    const uniqueViews = new Set(APP_ROUTE_METADATA.map((entry) => entry.view));
    assert.equal(uniqueViews.size, 38);
    for (const view of uniqueViews) {
      assert.equal(typeof LAZY_VIEW_LOADERS[view], 'function', `Missing lazy loader for ${view}`);
    }
  });

  it('deduplicates concurrent loads, caches resolved renderers, and clears failed loads', async () => {
    let calls = 0;
    const renderHome = () => {};
    const customLoaders = {
      home: async () => {
        calls += 1;
        await Promise.resolve();
        return renderHome;
      },
      broken: async () => {
        throw new Error('chunk load failed');
      },
    };

    const [a, b] = await Promise.all([
      loadViewRenderer('home', customLoaders),
      loadViewRenderer('home', customLoaders),
    ]);
    assert.equal(a, renderHome);
    assert.equal(b, renderHome);
    assert.equal(calls, 1);
    assert.equal(getCachedViewRenderer('home'), renderHome);

    await assert.rejects(() => loadViewRenderer('broken', customLoaders), /chunk load failed/);
    const fallback = await loadViewRenderer('nonexistent', customLoaders);
    assert.equal(typeof fallback, 'function');
  });

  it('allows eager pre-registration for synchronous callers without triggering dynamic import', () => {
    const customFn = () => {};
    registerEagerViewRenderers({ browse: customFn });
    assert.equal(getCachedViewRenderer('browse'), customFn);
  });
});

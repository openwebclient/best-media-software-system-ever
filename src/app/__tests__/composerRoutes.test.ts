import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { APP_ROUTE_MANIFEST, createTieredViewRegistry, isAppViewId } from '@openwebclient/app-kit/routing';
import {
  APP_ROUTE_METADATA,
  COMPOSER_ROUTES,
  assertRoutesCoveredByRegistry,
  clearViewRendererCacheForTests,
  composerViewRegistry,
  getCachedViewRenderer,
  loadViewRenderer,
  registerEagerViewRenderers,
} from '../composerRoutes.ts';

describe('composerRoutes (defineRoute + bindRouteLoaders)', () => {
  afterEach(() => {
    clearViewRendererCacheForTests();
  });

  it('covers every metadata route view with bound lazy loaders without duplicates', async () => {
    const uniqueViews = new Set(APP_ROUTE_METADATA.map((entry) => entry.view));
    assert.equal(uniqueViews.size, Object.keys(APP_ROUTE_MANIFEST).length);
    for (const view of uniqueViews) {
      assert.equal(isAppViewId(view), true, `Missing view ${view}`);
    }
    assert.equal(COMPOSER_ROUTES.length, APP_ROUTE_METADATA.length);
    const homeBound = COMPOSER_ROUTES.find((r) => r.path === '/');
    assert.equal(typeof homeBound?.loadView, 'function');
    const entry = await composerViewRegistry.load('home');
    assert.equal(typeof entry.mount, 'function');
  });

  it('deduplicates concurrent loads, caches resolved renderers, and clears failed loads', async () => {
    let calls = 0;
    const renderHome = () => {};
    const customRegistry = createTieredViewRegistry<unknown>({
      core: {
        home: async () => { calls += 1; await Promise.resolve(); return renderHome; },
        browse: async () => renderHome,
        library: async () => renderHome,
        details: async () => renderHome,
        player: async () => renderHome,
        'live-tv': async () => renderHome,
        comics: async () => renderHome,
        reader: async () => renderHome,
        watchlist: async () => renderHome,
        'open-media': async () => renderHome,
        search: async () => renderHome,
        profiles: async () => renderHome,
        settings: async () => renderHome,
      },
      loadExtended: async () => {
        throw new Error('chunk load failed');
      },
    });

    const [a, b] = await Promise.all([customRegistry.load('home'), customRegistry.load('home')]);
    assert.equal(typeof a.mount, 'function');
    assert.equal(a, b);
    assert.equal(calls, 1);
    assert.equal(customRegistry.getCached('home'), a);

    await assert.rejects(() => customRegistry.load('admin'), /chunk load failed/);
    await assert.rejects(() => loadViewRenderer('nonexistent'), /Unknown view/);
    assert.throws(() => getCachedViewRenderer('nonexistent'), /Unknown view/);
  });

  it('assertRoutesCoveredByRegistry passes for APP_ROUTE_METADATA and fails fast on unknown or missing views', () => {
    assert.doesNotThrow(() => assertRoutesCoveredByRegistry(APP_ROUTE_METADATA, true));
    assert.throws(
      () => assertRoutesCoveredByRegistry([{ view: 'nonexistent-view' }]),
      /Invalid routes/,
    );
    assert.throws(
      () => assertRoutesCoveredByRegistry([{ view: 'home' }], true),
      /Invalid routes/,
    );
  });

  it('allows eager pre-registration for synchronous callers without triggering dynamic import', () => {
    const customFn = () => {};
    registerEagerViewRenderers({ browse: customFn });
    assert.equal(getCachedViewRenderer('browse'), customFn);
  });
});

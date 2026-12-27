import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { selectCatalogState } from '#selectors';
import { requireHeroId } from '#test-fixtures';
import { canAutoplayHeroPreview, renderHomeView } from '../homeView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('homeView', () => {
  it('gates hero autoplay strictly on reducedMotion, lowMemory, saveData, and device class', () => {
    assert.equal(canAutoplayHeroPreview({ clientClass: 'desktop-browser' }), true);
    assert.equal(canAutoplayHeroPreview({ clientClass: 'browser', prefersReducedMotion: false, lowMemoryMode: false, saveData: false }), true);
    assert.equal(canAutoplayHeroPreview({ clientClass: 'browser', prefersReducedMotion: true }), false);
    assert.equal(canAutoplayHeroPreview({ clientClass: 'desktop-browser', lowMemoryMode: true }), false);
    assert.equal(canAutoplayHeroPreview({ clientClass: 'browser', isAnOldDevice: true }), false);
    assert.equal(canAutoplayHeroPreview({ clientClass: 'browser', saveData: true }), false);
    assert.equal(canAutoplayHeroPreview({ clientClass: 'tv' }), false);
    assert.equal(canAutoplayHeroPreview({ clientClass: 'smart-tv' }), false);
    assert.equal(canAutoplayHeroPreview({ clientClass: 'console' }), false);
  });

  it('mounts <sbc-hero> with watchlist state and home catalog rails', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    const heroId = requireHeroId(selectCatalogState(app.store.getState()).hero);

    await runWithDocument(() => {
      renderHomeView({ app, view: 'home', route: { path: '/', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });

    const initialHero = created.find((e) => e.tagName === 'SBC-HERO');
    assert.ok(initialHero);
    const initialListed = Boolean(initialHero['inWatchlist']);

    await app.toggleWatchlist({ id: heroId, title: 'Hero' });
    created.length = 0;
    await runWithDocument(() => {
      renderHomeView({ app, view: 'home', route: { path: '/', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });

    const toggledHero = created.find((e) => e.tagName === 'SBC-HERO');
    assert.equal(toggledHero?.['inWatchlist'], !initialListed);
    assert.ok(created.some((e) => e['className'] === 'bmsse-home-rails'));
  });
});

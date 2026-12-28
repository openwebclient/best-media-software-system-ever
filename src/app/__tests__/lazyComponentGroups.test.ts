import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  areComposerComponentsLoadedForView,
  ensureAudioMiniPlayerRegistered,
  ensureComposerComponentsForView,
  resolveComponentGroupsForView,
} from '../lazyComponentGroups.ts';
import { APP_ROUTE_METADATA } from '../routeTable.ts';

function createMockRegistry() {
  const defs = new Map<string, CustomElementConstructor>();
  return {
    defs,
    get(name: string) { return defs.get(name); },
    define(name: string, ctor: CustomElementConstructor) { defs.set(name, ctor); },
  };
}

describe('lazyComponentGroups', () => {
  it('maps every composer route view to its minimal domain component groups', () => {
    const uniqueViews = new Set(APP_ROUTE_METADATA.map((entry) => entry.view));
    for (const view of uniqueViews) {
      const groups = resolveComponentGroupsForView(view);
      assert.ok(groups.includes('shell'), `Expected shell group for ${view}`);
    }
    assert.deepEqual(resolveComponentGroupsForView('calendar'), ['shell', 'discovery']);
    assert.deepEqual(resolveComponentGroupsForView('community'), ['shell', 'discovery', 'ecosystem']);
    assert.deepEqual(resolveComponentGroupsForView('onboarding'), ['shell', 'account']);
    assert.deepEqual(resolveComponentGroupsForView('unknown-view'), ['shell']);
  });

  it('registers route-scoped Custom Elements lazily and reports loaded status accurately', async () => {
    const registry = createMockRegistry();
    assert.equal(areComposerComponentsLoadedForView('calendar', registry), false);
    assert.equal(areComposerComponentsLoadedForView('home', registry), false);

    const calendarTags = await ensureComposerComponentsForView('calendar', registry);
    assert.ok(calendarTags.includes('sbc-side-nav'));
    assert.ok(calendarTags.includes('sbc-release-calendar'));
    assert.equal(areComposerComponentsLoadedForView('calendar', registry), true);
    assert.equal(areComposerComponentsLoadedForView('player', registry), false);

    const sizeAfterCalendar = registry.defs.size;
    await ensureComposerComponentsForView('home', registry);
    assert.equal(registry.defs.size, sizeAfterCalendar);
    assert.equal(areComposerComponentsLoadedForView('home', registry), true);

    const audioTags = await ensureAudioMiniPlayerRegistered(registry);
    assert.ok(audioTags.includes('sbc-audio-mini-player'));
  });

  it('returns true/empty cleanly in SSR or Node environments without a registry', async () => {
    assert.equal(areComposerComponentsLoadedForView('calendar', null), true);
    assert.deepEqual(await ensureComposerComponentsForView('calendar', null), []);
    assert.deepEqual(await ensureAudioMiniPlayerRegistered(null), []);
  });
});

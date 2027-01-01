import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isAppViewId, type ComponentGroupId } from '@openwebclient/app-kit/routing';
import {
  areComposerComponentsLoadedForView,
  ensureAudioMiniPlayerRegistered,
  ensureComposerComponentsForView,
  registerComponentGroup,
} from '../lazyComponentGroups.ts';
import { APP_ROUTE_METADATA } from '../composerRoutes.ts';

const ALL_COMPONENT_GROUPS: readonly ComponentGroupId[] = [
  'shell', 'discovery', 'player', 'account', 'live', 'books', 'music', 'admin',
];

function createMockRegistry() {
  const defs = new Map<string, CustomElementConstructor>();
  return {
    defs,
    get(name: string) { return defs.get(name); },
    define(name: string, ctor: CustomElementConstructor) { defs.set(name, ctor); },
  };
}

describe('lazyComponentGroups', () => {
  it('maps every composer route view to its minimal domain component groups', async () => {
    for (const group of ALL_COMPONENT_GROUPS) {
      const tags = await registerComponentGroup(group, createMockRegistry());
      assert.ok(tags.length > 0, `Expected component loader for group "${group}" to register tags`);
    }
    const groupsFor = (view: string) => APP_ROUTE_METADATA.find((s) => s.view === view)?.componentGroups;
    const uniqueViews = new Set(APP_ROUTE_METADATA.map((entry) => entry.view));
    for (const view of uniqueViews) {
      const groups = isAppViewId(view) ? groupsFor(view) : undefined;
      assert.ok(groups && groups.includes('shell'), `Expected shell group for ${view}`);
      for (const group of groups) {
        assert.ok(ALL_COMPONENT_GROUPS.includes(group), `Missing loader for ${group}`);
      }
    }
    assert.deepEqual(groupsFor('calendar'), ['shell', 'discovery']);
    assert.deepEqual(groupsFor('community'), ['shell', 'discovery']);
    assert.deepEqual(groupsFor('onboarding'), ['shell', 'account']);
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

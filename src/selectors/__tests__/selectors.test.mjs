import assert from 'node:assert/strict';
import test from 'node:test';
import {
  selectCatalogState,
  selectIsItemInWatchlist,
  selectLiveTvState,
  selectProfilesState,
  selectSelectedItem,
  selectWatchlist,
} from '../index.js';

test('composer atomic selectors provide safe fallbacks and read normalized slices', () => {
  assert.equal(selectSelectedItem({}), null);
  assert.deepEqual(selectWatchlist({}), []);
  assert.equal(selectIsItemInWatchlist({}, 'item-1'), false);
  assert.deepEqual(selectLiveTvState({}), { channels: [], programs: [], timers: [] });
  assert.deepEqual(selectProfilesState({}), { items: [], activeProfileId: null });

  const state = {
    catalog: { selectedItem: { id: 'item-42', title: 'Pilot' }, rails: [] },
    watchlist: [{ id: 'item-42' }],
  };
  assert.equal(selectCatalogState(state).selectedItem.id, 'item-42');
  assert.equal(selectSelectedItem(state).title, 'Pilot');
  assert.equal(selectIsItemInWatchlist(state, 'item-42'), true);
});

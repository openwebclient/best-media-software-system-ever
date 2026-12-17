import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ComposerState } from '../../types.ts';
import {
  selectActiveProfile,
  selectCatalogState,
  selectDeviceContext,
  selectIsItemInWatchlist,
  selectLiveTvState,
  selectProfilesState,
  selectSelectedItem,
  selectWatchHistory,
  selectWatchlist,
} from '../index.ts';

describe('Composer Atomic Selectors', () => {
  it('returns safe fallbacks on empty or undefined state', () => {
    assert.equal(selectSelectedItem({}), null);
    assert.deepEqual(selectWatchlist({}), []);
    assert.deepEqual(selectWatchHistory({}), []);
    assert.equal(selectActiveProfile({}), null);
    assert.equal(selectIsItemInWatchlist({}, 'missing'), false);
    assert.deepEqual(selectLiveTvState({}).timers, []);
    assert.equal(selectDeviceContext({}).targetId, 'desktop-web');
  });

  it('reads normalized catalog, watchlist, history, profiles, and liveTv slices accurately', () => {
    const state: Partial<ComposerState> = {
      catalog: {
        hero: null,
        selectedItem: { id: 'ep-1', title: 'Episode 1' },
        rails: [],
        searchResults: [],
        query: '',
      },
      watchlist: [{ id: 'ep-1', title: 'Episode 1' }],
      watchHistory: [{ id: 'ep-1', title: 'Episode 1' }],
      profiles: {
        items: [
          { id: 'p-1', name: 'Primary', isKids: false },
          { id: 'p-2', name: 'Kids', isKids: true },
        ],
        activeProfileId: 'p-2',
      },
      liveTv: { channels: [{ id: 'ch-1', title: 'Ch 1' }], programs: [], timers: [{ id: 't-1' }] },
    };

    assert.equal(selectCatalogState(state).selectedItem?.['id'], 'ep-1');
    assert.equal(selectSelectedItem(state)?.['title'], 'Episode 1');
    assert.equal(selectIsItemInWatchlist(state, 'ep-1'), true);
    assert.equal(selectWatchHistory(state).length, 1);
    assert.equal(selectProfilesState(state).items.length, 2);
    assert.equal(selectActiveProfile(state)?.id, 'p-2');
    assert.equal(selectLiveTvState(state).timers.length, 1);
  });
});

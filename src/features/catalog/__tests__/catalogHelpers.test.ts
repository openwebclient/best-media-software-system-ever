import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_LIVE_CHANNELS } from '@openwebclient/backend-contract';
import { createDefaultClientState } from '@openwebclient/core';
import type { ComposerState } from '#types';
import { findLiveChannelAsDetails, toCatalogCard, toContentDetailsItem } from '../catalogHelpers.ts';

describe('catalogHelpers unit tests', () => {
  it('should normalize catalog records and content details items safely', () => {
    const card = toCatalogCard({ id: 'feature-001', title: 'Sintel', kind: 'MOVIE' });
    assert.equal(card.posterUrl, './artwork/sintel.jpg');
    assert.equal(toContentDetailsItem(null), null);
    assert.equal(toContentDetailsItem({ id: 'x1' })?.title, 'x1');
  });

  it('should resolve live channels from store or DEFAULT_LIVE_CHANNELS fallback', () => {
    const state: ComposerState = {
      ...createDefaultClientState(),
      libraries: [],
      liveTv: { channels: [{ id: 'ch-live', title: 'Studio Live', nowPlaying: 'News' }], programs: [], timers: [] },
      adminInfo: null,
      maturityUnlocked: false,
      privacy: { doNotSell: false },
      selectedPlanId: 'free',
    };
    assert.equal(findLiveChannelAsDetails(state, 'ch-live')?.title, 'Studio Live');
    const firstPresetId = String(DEFAULT_LIVE_CHANNELS[0]?.id ?? '');
    assert.ok(findLiveChannelAsDetails(state, firstPresetId));
  });
});

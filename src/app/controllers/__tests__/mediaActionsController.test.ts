import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { normalizeMediaItem } from '@openwebclient/backend-contract';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import type { MediaEpisode } from '@openwebclient/data-types';
import type { TelemetryEnvelope } from '@openwebclient/core';
import type { ComposerApp } from "#types";
import {
  assertRecord,
  assertString,
  createTargetConfigFixture,
  isRecord,
  requireHeroId,
  requireMediaRef,
} from "#test-fixtures";
import { createMediaActionsController } from '../mediaActionsController.ts';
import { createMediaApp } from "#app/createMediaApp";

describe('MediaActionsController (Full Actions & Analytics Coverage)', () => {
  it('should reject missing required dependencies with TypeError', () => {
    assert.throws(() => Reflect.apply(createMediaActionsController, undefined, [{}]), TypeError);
  });
  let events: TelemetryEnvelope[];
  let sut: ComposerApp;

  beforeEach(async () => {
    events = [];
    sut = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      telemetrySinks: [(ev) => events.push(ev)],
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await sut.boot();
  });

  const eventNames = () => events.map((e) => e.eventName);

  it('tracks catalog, episode selection, playback start/stop, and audio playback events', async () => {
    const initialState = sut.store.getState();
    const heroId = requireHeroId(initialState.catalog.hero);
    await sut.openItemDetails(heroId);
    await sut.playItem(heroId);
    await sut.stopPlayback();
    await sut.searchCatalog('Atmospheric');

    const currentState = sut.store.getState();
    const railItems = currentState.catalog.rails
      .flatMap((r) => (Array.isArray(r['items']) ? r['items'] : []))
      .filter(isRecord);
    const series = railItems.find((i) => Array.isArray(i['episodes']) && i['episodes'].length > 0);
    if (series && Array.isArray(series['episodes'])) {
      const episodes = series['episodes'].filter(
        (ep): ep is MediaEpisode => isRecord(ep) && typeof ep['id'] === 'string' && typeof ep['title'] === 'string',
      );
      const firstEp = episodes[0];
      const seriesId = typeof series['id'] === 'string' ? series['id'] : undefined;
      if (firstEp) {
        await sut.playEpisode({ ...(seriesId !== undefined ? { id: seriesId } : {}), episodes }, firstEp);
        assert.ok(eventNames().includes('catalog:select_episode'));
      }
    }

    assert.ok(eventNames().includes('catalog:view_details'));
    assert.ok(eventNames().includes('playback:start'));
    assert.ok(eventNames().includes('playback:stop'));
    assert.ok(eventNames().includes('catalog:search'));
  });

  it('enforces maturity PIN gate for Kids profiles and unlocks after valid PIN verification', async () => {
    const kids = await sut.upsertProfile({ id: 'p-kids', name: 'Kids', isKids: true });
    await sut.selectProfile(assertString(kids.id));

    const origGet = sut.backend.catalog.getItemDetails;
    sut.backend.catalog.getItemDetails = async () =>
      normalizeMediaItem({
        id: 'mature-1',
        title: 'Mature Show',
        kind: 'FEATURE',
        rating: 'TV-MA',
        durationSec: 1200,
      });

    const blocked = assertRecord(await sut.playItem('mature-1'));
    assert.equal(blocked['blocked'], true);
    assert.ok(eventNames().includes('playback:maturity_blocked'));

    assert.equal(sut.verifyMaturityPin('0000').verified, false);
    assert.equal(sut.verifyMaturityPin('1234').verified, true);
    assert.ok(eventNames().includes('profile:pin_verify'));

    sut.backend.catalog.getItemDetails = origGet;
  });

  it('handles watchlist, DVR schedule/cancel, library scan, auth, plans, and all privacy actions with analytics', async () => {
    const state = sut.store.getState();
    const hero = requireMediaRef(state.catalog.hero);
    await sut.toggleWatchlist(hero);
    await sut.toggleWatchlist(hero);

    const timer = assertRecord(await sut.scheduleRecording({
      programId: 'p-1',
      channelId: 'ch-1',
      name: 'Evening News',
    }));
    await sut.cancelRecording(assertString(timer['id']));
    await sut.triggerLibraryScan();

    const authRes = assertRecord(await sut.submitAuth({ mode: 'email', email: 'brad@example.com', password: 'pw' }));
    assert.equal(authRes['ok'], true);

    sut.selectPlan('premium');
    await sut.clearWatchHistory();
    sut.clearSearchHistory();
    sut.setDoNotSell(true);
    sut.setLocale('ar-SA');

    const names = eventNames();
    for (const expected of [
      'watchlist:remove',
      'watchlist:add',
      'livetv:record_schedule',
      'livetv:record_cancel',
      'admin:library_scan',
      'auth:login_attempt',
      'auth:login_success',
      'paywall:plan_select',
      'privacy:clear_watch_history',
      'privacy:clear_search_history',
      'privacy:do_not_sell',
      'settings:locale_change',
    ]) {
      assert.ok(names.includes(expected), `missing telemetry event: ${expected}`);
    }
  });
});

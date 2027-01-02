import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { normalizeMediaItem } from '@openwebclient/backend-contract';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import type { TelemetryEnvelope } from '@openwebclient/core';
import { createAdBreakManager } from '@openwebclient/media-ads';
import { selectCatalogFromStore, selectStoreState } from '#selectors';
import { createMediaApp } from '#app/createMediaApp';
import { assertRecord, assertString, createTargetConfigFixture, requireHeroId } from '#test-fixtures';
import type { ComposerApp } from '#types';
import { createPlaybackAndCatalogActions } from '../playbackAndCatalogActions.ts';

describe('playbackAndCatalogActions', () => {
  let events: TelemetryEnvelope[];
  let app: ComposerApp;

  beforeEach(async () => {
    events = [];
    app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      telemetrySinks: [(ev) => events.push(ev)],
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await app.boot();
  });

  it('should open item details, fall back cleanly on season fetch errors, and track search', async () => {
    app.backend.catalog.getSeasons = async () => { throw new Error('no seasons endpoint'); };
    const actions = createPlaybackAndCatalogActions({
      backend: app.backend,
      deviceContext: app.deviceContext,
      store: app.store,
      router: app.router,
      telemetry: app.telemetry,
      announcer: app.announcer,
      playback: app.playback,
      audioQueue: app.audioQueue,
      drm: app.drm,
      adBreakManager: app.adBreakManager,
    });

    await actions.openItemDetails('series-002');
    assert.equal(app.router.getCurrent().path, '/details/series-002');
    const results = await actions.searchCatalog('Sintel');
    assert.ok(results.length >= 1);
  });

  it('should return null when opening details or playing an unknown item ID', async () => {
    app.backend.catalog.getItemDetails = async () => null;
    assert.equal(await app.openItemDetails('missing-id'), null);
    assert.equal(await app.playItem('missing-id'), null);
  });

  it('should enqueue AUDIO items into audioQueue, record history, notify, and emit audio:play when audioQueue capability is enabled', async () => {
    app.backend.catalog.getItemDetails = async () =>
      normalizeMediaItem({ id: 'audio-track-1', title: 'Symphony No. 9', kind: 'AUDIO', rating: 'G', durationSec: 240 });

    const queueState = assertRecord(await app.playItem('audio-track-1'));
    assert.equal(assertRecord(queueState['currentTrack'])['id'], 'audio-track-1');
    assert.ok(events.some((e) => e.eventName === 'audio:play' && e.properties['itemId'] === 'audio-track-1'));
    assert.equal(selectStoreState(app.store).watchHistory[0]?.['id'], 'audio-track-1');
    assert.ok(selectStoreState(app.store).notifications.some((n) => String(n['message'] ?? '').includes('Symphony No. 9')));
  });

  it('should probe DRM key systems and start ad pods when playbackInfo includes DRM and adBreaks', async () => {
    let drmProbed = false;
    const startedPods: Array<Parameters<ReturnType<typeof createAdBreakManager>['startPod']>[0]> = [];
    const heroId = requireHeroId(selectCatalogFromStore(app.store).hero);
    const origResolve = app.backend.playback.resolvePlaybackInfo;
    app.backend.playback.resolvePlaybackInfo = async (id, opts) => ({
      ...(await origResolve(id, opts)),
      drm: { keySystem: 'com.widevine.alpha', licenseUrl: 'https://license.example.com' },
      adBreaks: [{ id: 'preroll-1', durationSec: 15 }],
    });

    const actions = createPlaybackAndCatalogActions({
      backend: app.backend,
      deviceContext: app.deviceContext,
      store: app.store,
      router: app.router,
      telemetry: app.telemetry,
      announcer: app.announcer,
      playback: app.playback,
      audioQueue: app.audioQueue,
      drm: { ...app.drm, probeSupportedKeySystem: async () => { drmProbed = true; throw new Error('EME unavailable in Node'); } },
      adBreakManager: { ...app.adBreakManager, startPod: (pod) => { startedPods.push(pod); return app.adBreakManager.startPod(pod); } },
    });

    const playbackState = assertRecord(await actions.playItem(heroId));
    assert.equal(drmProbed, true);
    assert.equal(startedPods.length, 1);
    assert.equal(startedPods[0]?.id, 'preroll-1');
    assert.equal(assertRecord(playbackState['item'])['id'], heroId);
    const lastInfo = actions.getLastPlaybackInfo();
    assert.ok(lastInfo);
    assert.equal(assertRecord(lastInfo.drm)['keySystem'], 'com.widevine.alpha');
    assert.equal(app.router.getCurrent().path, `/player/${heroId}`);
  });

  it('should allow mature playback for a Kids profile once the maturity PIN has been unlocked', async () => {
    const kids = await app.upsertProfile({ id: 'kids-1', name: 'Kids', isKids: true });
    await app.selectProfile(assertString(kids.id));

    const hero = selectCatalogFromStore(app.store).hero;
    const heroId = requireHeroId(hero);
    const origGet = app.backend.catalog.getItemDetails;
    app.backend.catalog.getItemDetails = async () =>
      normalizeMediaItem({ id: heroId, title: typeof hero?.['title'] === 'string' ? hero['title'] : 'Hero', rating: 'TV-MA' });

    const blocked = assertRecord(await app.playItem(heroId));
    assert.equal(blocked['blocked'], true);

    app.verifyMaturityPin('4321');
    const allowed = assertRecord(await app.playItem(heroId));
    assert.equal(allowed['blocked'], undefined);
    assert.equal(assertRecord(allowed['item'])['id'], heroId);
    app.backend.catalog.getItemDetails = origGet;
  });

  it('should chain upNextItem when playing a non-final episode and clear upNextItem on the finale', async () => {
    assert.equal(await app.playEpisode({ id: 's1', episodes: [] }, null), null);

    const ep1 = normalizeMediaItem({ id: 'ep-1', title: 'Pilot', kind: 'EPISODE', durationSec: 1400 });
    const ep2 = normalizeMediaItem({ id: 'ep-2', title: 'Finale', kind: 'EPISODE', durationSec: 1500 });
    app.backend.catalog.getItemDetails = async (id: string) => (id === 'ep-1' ? ep1 : ep2);

    const firstState = assertRecord(await app.playEpisode({ id: 'series-1', episodes: [ep1, ep2] }, ep1));
    assert.equal(assertRecord(firstState['upNextItem'])['id'], 'ep-2');

    const finaleState = assertRecord(await app.playEpisode({ id: 'series-1', episodes: [ep1, ep2] }, ep2));
    assert.equal(finaleState['upNextItem'], null);
  });

  it('should no-op stopPlayback when idle and notify backend + telemetry when stopping active playback', async () => {
    const idleRes = assertRecord(await app.stopPlayback());
    assert.equal(idleRes['status'], 'idle');
    assert.equal(events.some((e) => e.eventName === 'playback:stop'), false);

    const heroId = requireHeroId(selectCatalogFromStore(app.store).hero);
    await app.playItem(heroId);
    const stopped = assertRecord(await app.stopPlayback());
    assert.equal(stopped['status'], 'idle');
    assert.equal(events.some((e) => e.eventName === 'playback:stop'), true);
  });

  it('should update search query and results in store on searchCatalog', async () => {
    const results = await app.searchCatalog('Star');
    const searchState = selectStoreState(app.store);
    assert.equal(searchState.catalog.query, 'Star');
    assert.deepEqual(searchState.catalog.searchResults, results);
  });

  it('uses seriesId and seasonId for Episode Details and reuses loadedDetailsItem in playItem', async () => {
    const seasonCalls: string[] = [];
    const episodeCalls: Array<[string, string | undefined]> = [];
    let detailCalls = 0;
    const epItem = Object.assign(normalizeMediaItem({ id: 'ep-99', title: 'Ep 99', kind: 'EPISODE' }), { seriesId: 'ser-5', seasonId: 'sea-2' });
    app.backend.catalog.getItemDetails = async () => { detailCalls += 1; return epItem; };
    app.backend.catalog.getSeasons = async (id) => { seasonCalls.push(id); return [{ id: 'sea-1', title: 'S1' }, { id: 'sea-2', title: 'S2' }]; };
    app.backend.catalog.getEpisodes = async (id, sid) => { episodeCalls.push([id, sid]); return [{ id: 'ep-99', title: 'Ep 99', kind: 'EPISODE' }]; };

    await app.openItemDetails('ep-99');
    assert.deepEqual(seasonCalls, ['ser-5']);
    assert.deepEqual(episodeCalls, [['ser-5', 'sea-2']]);
    assert.equal(detailCalls, 1);

    await app.playItem('ep-99');
    assert.equal(detailCalls, 1);
  });

  it('skips redundant router.navigate when already on /details/:id', async () => {
    await app.router.navigate('/details/series-002');
    let navigateCalls = 0;
    const origNavigate = app.router.navigate.bind(app.router);
    const testRouter = { ...app.router, navigate: (...args: Parameters<typeof origNavigate>) => { navigateCalls += 1; return origNavigate(...args); } };
    const actions = createPlaybackAndCatalogActions({
      backend: app.backend, deviceContext: app.deviceContext, store: app.store, router: testRouter,
      telemetry: app.telemetry, announcer: app.announcer, playback: app.playback, audioQueue: app.audioQueue, drm: app.drm, adBreakManager: app.adBreakManager,
    });

    await actions.openItemDetails('series-002');
    assert.equal(navigateCalls, 0);
    assert.equal(selectCatalogFromStore(app.store).selectedItem?.['id'], 'series-002');
  });
});

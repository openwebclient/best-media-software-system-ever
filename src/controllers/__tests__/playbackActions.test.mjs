import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { createTargetConfigFixture } from '../../__tests__/fixtures.mjs';
import { createMediaApp } from '../../createMediaApp.ts';
import { createPlaybackAndCatalogActions } from '../playbackAndCatalogActions.ts';
import { isMatureRatingBlocked, startInitialAdPod } from '../playbackPolicyHelpers.ts';

describe('Playback & Catalog Actions + Policy Helpers', () => {
  describe('playbackPolicyHelpers', () => {
    it('should block mature ratings only when Kids profile is active and maturity PIN is locked', () => {
      assert.equal(isMatureRatingBlocked(true, 'TV-MA', false), true);
      assert.equal(isMatureRatingBlocked(true, 'r', false), true);
      assert.equal(isMatureRatingBlocked(true, 'NC-17', undefined), true);
      assert.equal(isMatureRatingBlocked(true, '18+', false), true);
      assert.equal(isMatureRatingBlocked(true, 'TV-MA', true), false);
      assert.equal(isMatureRatingBlocked(false, 'TV-MA', false), false);
      assert.equal(isMatureRatingBlocked(true, 'PG', false), false);
      assert.equal(isMatureRatingBlocked(true, '', false), false);
    });

    it('should start pre-roll ad pods using explicit ads or fallback single ad entry, and no-op when absent', () => {
      const started = [];
      const adManager = { startPod: (pod) => started.push(pod) };

      startInitialAdPod(null, adManager);
      startInitialAdPod({ adBreaks: [] }, adManager);
      startInitialAdPod({ adBreaks: [{ id: 'p1', durationSec: 30 }] }, null);
      assert.equal(started.length, 0);

      startInitialAdPod({
        adBreaks: [{ id: 'pod-explicit', ads: [{ id: 'a1', durationSec: 15 }, { id: 'a2', durationSec: 15 }] }],
      }, adManager);
      startInitialAdPod({
        adBreaks: [{ id: 'pod-fallback', durationSec: 20 }],
      }, adManager);
      startInitialAdPod({
        adBreaks: [{}],
      }, adManager);

      assert.deepEqual(started[0], {
        id: 'pod-explicit',
        ads: [{ id: 'a1', durationSec: 15 }, { id: 'a2', durationSec: 15 }],
      });
      assert.deepEqual(started[1], {
        id: 'pod-fallback',
        ads: [{ id: 'pod-fallback', durationSec: 20 }],
      });
      assert.deepEqual(started[2], {
        id: 'pod-preroll',
        ads: [{ id: 'ad-1', durationSec: 15 }],
      });
    });
  });

  describe('createPlaybackAndCatalogActions', () => {
    let events;
    let app;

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

    it('should return null when opening details or playing an unknown item ID', async () => {
      app.backend.catalog.getItemDetails = async () => null;
      assert.equal(await app.openItemDetails('missing-id'), null);
      assert.equal(await app.playItem('missing-id'), null);
    });

    it('should enqueue AUDIO items into audioQueue and emit audio:play when audioQueue capability is enabled', async () => {
      app.backend.catalog.getItemDetails = async () => ({
        id: 'audio-track-1',
        title: 'Symphony No. 9',
        kind: 'AUDIO',
        rating: 'G',
        durationSec: 240,
      });

      const queueState = await app.playItem('audio-track-1');
      assert.equal(queueState.currentTrack.id, 'audio-track-1');
      assert.ok(events.some((e) => e.eventName === 'audio:play' && e.properties.itemId === 'audio-track-1'));
    });

    it('should probe DRM key systems and start ad pods when playbackInfo includes DRM and adBreaks', async () => {
      let drmProbed = false;
      const startedPods = [];
      const hero = app.store.getState().catalog.hero;
      const origResolve = app.backend.playback.resolvePlaybackInfo;
      app.backend.playback.resolvePlaybackInfo = async (id, opts) => {
        const info = await origResolve(id, opts);
        return {
          ...info,
          drm: { keySystem: 'com.widevine.alpha', licenseUrl: 'https://license.example.com' },
          adBreaks: [{ id: 'preroll-1', durationSec: 15 }],
        };
      };

      const actions = createPlaybackAndCatalogActions({
        backend: app.backend,
        deviceContext: app.deviceContext,
        store: app.store,
        router: app.router,
        telemetry: app.telemetry,
        announcer: app.announcer,
        playback: app.playback,
        audioQueue: app.audioQueue,
        drm: {
          probeSupportedKeySystem: async () => {
            drmProbed = true;
            throw new Error('EME unavailable in Node');
          },
        },
        adBreakManager: {
          startPod: (pod) => startedPods.push(pod),
        },
      });

      const playbackState = await actions.playItem(hero.id);
      assert.equal(drmProbed, true);
      assert.equal(startedPods.length, 1);
      assert.equal(startedPods[0].id, 'preroll-1');
      assert.equal(playbackState.item.id, hero.id);
      assert.equal(actions.getLastPlaybackInfo().drm.keySystem, 'com.widevine.alpha');
      assert.equal(app.router.getCurrent().path, `/watch/${hero.id}`);
    });

    it('should allow mature playback for a Kids profile once the maturity PIN has been unlocked', async () => {
      const kids = await app.upsertProfile({ id: 'kids-1', name: 'Kids', isKids: true });
      await app.selectProfile(kids.id);

      const hero = app.store.getState().catalog.hero;
      const origGet = app.backend.catalog.getItemDetails;
      app.backend.catalog.getItemDetails = async () => ({
        ...hero,
        id: hero.id,
        rating: 'TV-MA',
      });

      const blocked = await app.playItem(hero.id);
      assert.equal(blocked.blocked, true);

      app.verifyMaturityPin('4321');
      const allowed = await app.playItem(hero.id);
      assert.equal(allowed.blocked, undefined);
      assert.equal(allowed.item.id, hero.id);

      app.backend.catalog.getItemDetails = origGet;
    });

    it('should chain upNextItem when playing a non-final episode and clear upNextItem on the finale', async () => {
      assert.equal(await app.playEpisode({ id: 's1', episodes: [] }, null), null);

      const ep1 = { id: 'ep-1', title: 'Pilot', kind: 'EPISODE', durationSec: 1400 };
      const ep2 = { id: 'ep-2', title: 'Finale', kind: 'EPISODE', durationSec: 1500 };
      app.backend.catalog.getItemDetails = async (id) => (id === 'ep-1' ? ep1 : ep2);

      const firstState = await app.playEpisode({ id: 'series-1', episodes: [ep1, ep2] }, ep1);
      assert.equal(firstState.upNextItem?.id, 'ep-2');

      const finaleState = await app.playEpisode({ id: 'series-1', episodes: [ep1, ep2] }, ep2);
      assert.equal(finaleState.upNextItem, null);
    });

    it('should no-op stopPlayback when idle and notify backend + telemetry when stopping active playback', async () => {
      const idleRes = await app.stopPlayback();
      assert.equal(idleRes.status, 'idle');
      assert.equal(events.some((e) => e.eventName === 'playback:stop'), false);

      const hero = app.store.getState().catalog.hero;
      await app.playItem(hero.id);
      const stopped = await app.stopPlayback();
      assert.equal(stopped.status, 'idle');
      assert.equal(events.some((e) => e.eventName === 'playback:stop'), true);
    });

    it('should update search query and results in store on searchCatalog', async () => {
      const results = await app.searchCatalog('Star');
      assert.equal(app.store.getState().catalog.query, 'Star');
      assert.deepEqual(app.store.getState().catalog.searchResults, results);
    });
  });
});

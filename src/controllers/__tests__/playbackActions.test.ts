import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  createAdBreakManager,
  createInMemoryBackendAdapter,
  normalizeMediaItem,
  type PlaybackInfoResult,
  type TelemetryEnvelope,
} from 'shared-browser-client-components';
import type { ComposerApp } from '../../types.ts';
import {
  assertRecord,
  assertString,
  createTargetConfigFixture,
  requireHeroId,
} from '../../__tests__/fixtures.ts';
import { createMediaApp } from '../../createMediaApp.ts';
import { createPlaybackAndCatalogActions } from '../playbackAndCatalogActions.ts';
import { isMatureRatingBlocked, startInitialAdPod } from '../playbackPolicyHelpers.ts';

function makePlaybackInfo(adBreaks: Array<Record<string, unknown>>): PlaybackInfoResult {
  return {
    itemId: 'test-item',
    streamUrl: 'https://example.com/stream.m3u8',
    format: 'hls',
    playMethod: 'DirectPlay',
    audioTracks: [],
    subtitleTracks: [],
    skipSegments: [],
    trickplayCues: [],
    adBreaks,
  };
}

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
      const started: Array<Parameters<ReturnType<typeof createAdBreakManager>['startPod']>[0]> = [];
      const baseAdManager = createAdBreakManager();
      const adManager: ReturnType<typeof createAdBreakManager> = {
        ...baseAdManager,
        startPod: (pod) => {
          started.push(pod);
          return baseAdManager.startPod(pod);
        },
      };

      startInitialAdPod(null, adManager);
      startInitialAdPod(makePlaybackInfo([]), adManager);
      startInitialAdPod(makePlaybackInfo([{ id: 'p1', durationSec: 30 }]), null);
      assert.equal(started.length, 0);

      startInitialAdPod(makePlaybackInfo([{ id: 'pod-explicit', ads: [{ id: 'a1', durationSec: 15 }, { id: 'a2', durationSec: 15 }] }]), adManager);
      startInitialAdPod(makePlaybackInfo([{ id: 'pod-fallback', durationSec: 20 }]), adManager);
      startInitialAdPod(makePlaybackInfo([{}]), adManager);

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

    it('should return null when opening details or playing an unknown item ID', async () => {
      app.backend.catalog.getItemDetails = async () => null;
      assert.equal(await app.openItemDetails('missing-id'), null);
      assert.equal(await app.playItem('missing-id'), null);
    });

    it('should enqueue AUDIO items into audioQueue and emit audio:play when audioQueue capability is enabled', async () => {
      app.backend.catalog.getItemDetails = async () =>
        normalizeMediaItem({
          id: 'audio-track-1',
          title: 'Symphony No. 9',
          kind: 'AUDIO',
          rating: 'G',
          durationSec: 240,
        });

      const queueState = assertRecord(await app.playItem('audio-track-1'));
      assert.equal(assertRecord(queueState['currentTrack'])['id'], 'audio-track-1');
      assert.ok(events.some((e) => e.eventName === 'audio:play' && e.properties['itemId'] === 'audio-track-1'));
    });

    it('should probe DRM key systems and start ad pods when playbackInfo includes DRM and adBreaks', async () => {
      let drmProbed = false;
      const startedPods: Array<Parameters<ReturnType<typeof createAdBreakManager>['startPod']>[0]> = [];
      const state = app.store.getState();
      const heroId = requireHeroId(state.catalog.hero);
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
          ...app.drm,
          probeSupportedKeySystem: async () => {
            drmProbed = true;
            throw new Error('EME unavailable in Node');
          },
        },
        adBreakManager: {
          ...app.adBreakManager,
          startPod: (pod) => {
            startedPods.push(pod);
            return app.adBreakManager.startPod(pod);
          },
        },
      });

      const playbackState = assertRecord(await actions.playItem(heroId));
      assert.equal(drmProbed, true);
      assert.equal(startedPods.length, 1);
      assert.equal(startedPods[0]?.id, 'preroll-1');
      assert.equal(assertRecord(playbackState['item'])['id'], heroId);
      const lastInfo = actions.getLastPlaybackInfo();
      assert.ok(lastInfo);
      assert.equal(assertRecord(lastInfo.drm)['keySystem'], 'com.widevine.alpha');
      assert.equal(app.router.getCurrent().path, `/watch/${heroId}`);
    });

    it('should allow mature playback for a Kids profile once the maturity PIN has been unlocked', async () => {
      const kids = await app.upsertProfile({ id: 'kids-1', name: 'Kids', isKids: true });
      await app.selectProfile(assertString(kids.id));

      const state = app.store.getState();
      const hero = state.catalog.hero;
      const heroId = requireHeroId(hero);
      const origGet = app.backend.catalog.getItemDetails;
      app.backend.catalog.getItemDetails = async () =>
        normalizeMediaItem({
          id: heroId,
          title: typeof hero?.['title'] === 'string' ? hero['title'] : 'Hero',
          rating: 'TV-MA',
        });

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

      const state = app.store.getState();
      const heroId = requireHeroId(state.catalog.hero);
      await app.playItem(heroId);
      const stopped = assertRecord(await app.stopPlayback());
      assert.equal(stopped['status'], 'idle');
      assert.equal(events.some((e) => e.eventName === 'playback:stop'), true);
    });

    it('should update search query and results in store on searchCatalog', async () => {
      const results = await app.searchCatalog('Star');
      const searchState = app.store.getState();
      assert.equal(searchState.catalog.query, 'Star');
      assert.deepEqual(searchState.catalog.searchResults, results);
    });
  });
});

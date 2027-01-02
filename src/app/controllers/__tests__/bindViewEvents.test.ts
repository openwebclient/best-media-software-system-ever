import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { selectCatalogState, selectStoreState } from '#selectors';
import { createMediaApp } from '#app/createMediaApp';
import { assertRecord, createTargetConfigFixture, requireHeroId } from '#test-fixtures';
import type { ComposerApp } from '#types';
import { bindViewEvents } from '../bindViewEvents.ts';

function createMockEventTarget() {
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  return {
    listeners,
    addEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (!fn) return;
      const set = listeners.get(type) ?? new Set<EventListenerOrEventListenerObject>();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (fn) listeners.get(type)?.delete(fn);
    },
    dispatchEvent: () => true,
    async dispatch(type: string, detail: Record<string, unknown> = {}) {
      const event = new CustomEvent(type, { detail });
      for (const fn of listeners.get(type) ?? []) {
        if (typeof fn === 'function') await fn(event);
        else await fn.handleEvent(event);
      }
    },
  };
}

describe('bindViewEvents', () => {
  let app: ComposerApp;
  let tracked: string[];

  beforeEach(async () => {
    tracked = [];
    app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      telemetrySinks: [(ev) => tracked.push(ev.eventName)],
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await app.boot();
  });

  it('should route hero, details, player, search, settings, privacy, and error-recovery events and unbind cleanly', async () => {
    const root = createMockEventTarget();
    let renders = 0;
    const unbind = bindViewEvents(app, root, () => { renders += 1; });

    const hero = selectCatalogState(selectStoreState(app.store)).hero;
    const heroId = requireHeroId(hero);

    await root.dispatch('sbc-navigate', { path: '/browse' });
    assert.equal(app.router.getCurrent().path, '/browse');

    await root.dispatch('sbc-details-breadcrumb', { path: '/libraries' });
    assert.equal(app.router.getCurrent().path, '/libraries');

    await root.dispatch('sbc-hero-action', { action: 'details', item: hero });
    await root.dispatch('sbc-hero-action', { action: 'watchlist', item: hero });
    await root.dispatch('sbc-hero-action', { action: 'play', item: hero });
    await root.dispatch('sbc-select-item', { id: heroId });
    await root.dispatch('sbc-details-action', { action: 'watchlist', item: hero });
    await root.dispatch('sbc-details-action', { action: 'download', item: hero });
    await root.dispatch('sbc-details-action', { action: 'play', item: hero });

    const ep1 = { id: heroId, title: 'Ep 1', kind: 'EPISODE', durationSec: 1200 };
    const ep2 = { id: heroId, title: 'Ep 2', kind: 'EPISODE', durationSec: 1200 };
    await root.dispatch('sbc-select-episode', { item: { id: 'ser-1', episodes: [ep1, ep2] }, episode: ep1 });

    await root.dispatch('sbc-player-action', { command: 'toggle-play' });
    await root.dispatch('sbc-player-action', { command: 'toggle-play' });
    await root.dispatch('sbc-player-action', { command: 'seek-forward' });
    await root.dispatch('sbc-player-action', { command: 'seek-back' });
    await root.dispatch('sbc-player-action', { command: 'seek', positionSec: 42 });
    await root.dispatch('sbc-player-action', { command: 'set-subtitle', subtitleTrack: 'en' });
    await root.dispatch('sbc-player-action', { command: 'set-audio', audioTrack: 'en-51' });
    await root.dispatch('sbc-player-action', { command: 'set-rate', rate: 1.5 });
    await root.dispatch('sbc-player-action', { command: 'download' });
    await root.dispatch('sbc-player-action', { command: 'skip' });
    await root.dispatch('sbc-player-action', { command: 'play-next' });
    await root.dispatch('sbc-player-timeupdate', { positionSec: 55 });

    await root.dispatch('sbc-search', { query: 'Star' });
    await root.dispatch('sbc-setting-change', { key: 'closedCaptions', value: true });
    await root.dispatch('sbc-setting-change', { key: 'appLanguage', value: 'ar-SA' });
    await root.dispatch('sbc-subtitle-style-change', { fontSize: 'large' });
    await root.dispatch('sbc-privacy-action', { action: 'clear-watch-history' });
    await root.dispatch('sbc-privacy-action', { action: 'clear-search-history' });
    await root.dispatch('sbc-privacy-action', { action: 'do-not-sell' });
    await root.dispatch('sbc-error-recovery', { action: 'reauth' });
    assert.equal(app.router.getCurrent().path, '/settings');
    assert.equal(app.router.getCurrent().query['tab'], 'servers');
    assert.equal(app.router.getCurrent().query['reauth'], '1');
    await root.dispatch('sbc-dismiss-notification', { id: 'n-1' });

    assert.equal(selectStoreState(app.store).privacy.doNotSell, true);
    assert.ok(renders >= 5);
    for (const ev of ['downloads:queue', 'privacy:clear_search_history', 'privacy:do_not_sell', 'settings:change', 'settings:subtitle_style_change', 'error:recovery']) {
      assert.ok(tracked.includes(ev), `missing tracked telemetry: ${ev}`);
    }

    unbind();
    for (const set of root.listeners.values()) assert.equal(set.size, 0);
  });

  it('should route the series primary CTA to the first episode and episode selection to that episode', async () => {
    const root = createMockEventTarget();
    const unbind = bindViewEvents(app, root, () => {});
    const episode = { id: 'ep-201', title: 'E1: The Mad Scientist (1941)', kind: 'EPISODE', durationSec: 620 };
    const series = { id: 'series-002', title: 'Fleischer Classics', episodes: [episode, { id: 'ep-202', title: 'E2', kind: 'EPISODE', durationSec: 615 }] };

    await root.dispatch('sbc-details-action', { action: 'play', item: series });
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(app.router.getCurrent().path, '/player/ep-201');

    app.router.navigate('/details/series-002');
    await root.dispatch('sbc-select-episode', { item: series, episode });
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(app.router.getCurrent().path, '/player/ep-201');

    const scifi = await app.backend.catalog.getItemDetails('scifi-008');
    const firstScifiEpisode = scifi?.episodes?.[0];
    assert.ok(scifi && firstScifiEpisode);
    app.router.navigate('/details/scifi-008');
    await root.dispatch('sbc-select-episode', { item: scifi, episode: firstScifiEpisode });
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(app.router.getCurrent().path, '/player/scifi-008-s1e1');

    await root.dispatch('sbc-details-action', { action: 'play', item: { id: 'ep-202', title: 'E2', kind: 'EPISODE', seriesId: 'series-002', episodes: [episode, { id: 'ep-202', title: 'E2', kind: 'EPISODE' }] } });
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(app.router.getCurrent().path, '/player/ep-202');

    unbind();
    for (const set of root.listeners.values()) assert.equal(set.size, 0);
  });

  it('should route VOD playback end, autoplayNext guards, end-slate actions, and ended live streams', async () => {
    const root = createMockEventTarget();
    const unbind = bindViewEvents(app, root, () => {});

    const heroId = requireHeroId(selectCatalogState(app.store.getState()).hero);
    await app.playItem(heroId);
    await root.dispatch('sbc-player-ended', {});
    assert.equal(app.router.getCurrent().path, '/end-slate');

    await root.dispatch('sbc-endslate-action', { action: 'replay', item: { id: heroId } });
    await root.dispatch('sbc-endslate-action', { action: 'select-similar', id: heroId });
    await root.dispatch('sbc-endslate-action', { action: 'back' });
    assert.equal(app.router.getCurrent().path, '/');

    await root.dispatch('sbc-autoplay-change', { autoplayNext: true });
    assert.equal(selectStoreState(app.store).settings['autoplayNext'], true);

    await app.playItem(heroId, { upNextItem: { id: 'series-002', title: 'Next' } });
    const watchPath = app.router.getCurrent().path;
    await root.dispatch('sbc-player-ended', { isLive: false, autoplayNext: false });
    assert.equal(app.router.getCurrent().path, watchPath);

    await app.playItem(heroId, { upNextItem: { id: 'series-002', title: 'Next' } });
    await root.dispatch('sbc-player-ended', { isLive: false, autoplayNext: true });
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(app.router.getCurrent().path, '/player/series-002');

    await root.dispatch('sbc-live-ended', { reason: 'broadcast-complete' });
    assert.equal(app.router.getCurrent().path, '/live-tv');
    assert.ok(selectStoreState(app.store).notifications.some((n) => String(n['message'] ?? '').includes('Live broadcast ended')));

    unbind();
    for (const set of root.listeners.values()) assert.equal(set.size, 0);
  });

  it('blocks phantom toggle-play without a media source and retries failed player hydration', async () => {
    const root = createMockEventTarget();
    const unbind = bindViewEvents(app, root, () => {});

    await root.dispatch('sbc-player-action', { command: 'toggle-play' });
    const idle = app.playback.getState();
    assert.equal(idle.status, 'idle');
    assert.equal(idle.item, null);
    assert.equal(idle.streamUrl, null);
    assert.ok(tracked.includes('playback:toggle_blocked'));

    const heroId = requireHeroId(selectCatalogState(app.store.getState()).hero);
    await app.playItem(heroId);
    await root.dispatch('sbc-player-action', { command: 'toggle-play' });
    assert.equal(app.playback.getState().status, 'paused');

    app.router.navigate('/player/missing-player');
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(assertRecord(selectStoreState(app.store).activeError)['code'], 'ERR_NOT_FOUND');
    await root.dispatch('sbc-error-recovery', { action: 'retry' });
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(app.router.getCurrent().path, '/player/missing-player');
    assert.equal(assertRecord(selectStoreState(app.store).activeError)['code'], 'ERR_NOT_FOUND');

    app.router.navigate('/browse');
    await root.dispatch('sbc-error-recovery', { action: 'retry' });
    assert.equal(app.router.getCurrent().path, '/');

    unbind();
  });

  it('wires set-subtitle deliveryUrl loading, PGS burn-in renegotiation, and set-audio renegotiation', async () => {
    const loadCalls: Array<Record<string, unknown>> = [];
    const renegotiateCalls: Array<Record<string, unknown>> = [];
    const baseRoot = createMockEventTarget();
    const root = {
      ...baseRoot,
      querySelector: (sel: string) => (sel === 'sbc-video-player' ? { loadMedia: async (opts: Record<string, unknown>) => { loadCalls.push(opts); } } : null),
    };
    const heroId = requireHeroId(selectCatalogState(selectStoreState(app.store)).hero);
    const pbInfo = {
      itemId: heroId, mediaSourceId: 'ms-1', streamUrl: 'https://jf.example/stream.mp4', format: 'direct', playMethod: 'DirectPlay',
      audioTracks: ['en', 'ja'], subtitleTracks: ['off', 'en', 'pgs'], skipSegments: [], trickplayCues: [], adBreaks: [],
      subtitleTrackDescriptors: [
        { id: 'en', index: 2, language: 'en', deliveryUrl: 'https://jf.example/sub/en.vtt', fallbackUrls: ['https://jf.example/sub/en.srt'] },
        { id: 'pgs', index: 3, language: 'en', codec: 'pgssub', requiresServerBurnIn: true },
      ],
    };
    const testApp: ComposerApp = {
      ...app,
      getLastPlaybackInfo: () => pbInfo,
      backend: {
        ...app.backend,
        playback: {
          ...app.backend.playback,
          resolvePlaybackInfo: async (_id, opts) => {
            renegotiateCalls.push(opts ?? {});
            return { ...pbInfo, streamUrl: 'https://jf.example/transcode.m3u8', format: 'hls', subtitleRequiresServerBurnIn: opts?.subtitleStreamIndex === 3 };
          },
        },
      },
    };
    const unbind = bindViewEvents(testApp, root, () => {});
    testApp.playback.load({ id: heroId, title: 'Hero' }, { playbackInfo: pbInfo });

    await baseRoot.dispatch.call(root, 'sbc-player-action', { command: 'set-subtitle', subtitleTrack: 'en' });
    assert.equal(app.playback.getState().subtitleTrack, 'en');
    assert.equal(loadCalls[0]?.['subtitlesUrl'], 'https://jf.example/sub/en.vtt');
    assert.deepEqual(loadCalls[0]?.['subtitleFallbackUrls'], ['https://jf.example/sub/en.srt']);

    await baseRoot.dispatch.call(root, 'sbc-player-action', { command: 'set-subtitle', subtitleTrack: 'pgs' });
    assert.equal(renegotiateCalls[0]?.['subtitleStreamIndex'], 3);
    assert.equal(loadCalls[1]?.['streamUrl'], 'https://jf.example/transcode.m3u8');

    await baseRoot.dispatch.call(root, 'sbc-player-action', { command: 'set-audio', audioTrack: 'ja' });
    assert.equal(app.playback.getState().audioTrack, 'ja');
    assert.equal(renegotiateCalls[1]?.['audioStreamIndex'], 1);
    unbind();
  });

});

import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { createInMemoryBackendAdapter, type SbcVideoPlayer } from 'shared-browser-client-components';
import { createTargetConfigFixture, isRecord, requireHeroId } from '../../__tests__/fixtures.ts';
import { createMediaApp } from '../../createMediaApp.ts';
import { selectCatalogState } from '../../selectors/index.ts';
import type { ComposerApp } from '../../types.ts';
import { bindViewEvents } from '../bindViewEvents.ts';
import { mountMediaViews } from '../mountMediaViews.ts';
import { renderActiveView, type PlayerMountContext } from '../renderActiveView.ts';
import { CATALOG_VIEW_RENDERERS } from '../renderers/catalogViews.ts';
import { buildComposerDetailsItem } from '../renderers/detailsPayload.ts';

function isHtmlElement(v: unknown): v is HTMLElement {
  return isRecord(v);
}

function asHtmlElement(el: object): HTMLElement {
  if (!isHtmlElement(el)) throw new TypeError('Expected HTMLElement mock');
  return el;
}

function isVideoPlayerLike(v: unknown): v is SbcVideoPlayer {
  return isRecord(v);
}

function asVideoPlayer(el: object): SbcVideoPlayer {
  if (!isVideoPlayerLike(el)) throw new TypeError('Expected SbcVideoPlayer mock');
  return el;
}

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
      if (!fn) return;
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent() { return true; },
    async dispatch(type: string, detail: Record<string, unknown> = {}) {
      const ev = new CustomEvent(type, { detail });
      for (const fn of listeners.get(type) ?? []) {
        if (typeof fn === 'function') await fn(ev);
        else await fn.handleEvent(ev);
      }
    },
  };
}

describe('0.1.19 UX Adoption: details kinds, watchlist sync, modality, and player autoplay', () => {
  let app: ComposerApp;

  beforeEach(async () => {
    app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await app.boot();
  });

  it('builds dedicated movie, series, live, and collection details payloads with breadcrumbs', () => {
    const animeFilm = buildComposerDetailsItem({ id: 'feature-001', title: 'Sintel', kind: 'ANIME', libraryId: 'lib-movies' }, false, './art.jpg');
    assert.equal(animeFilm.contentKind, 'movie');
    assert.equal(animeFilm.inWatchlist, false);
    assert.equal(animeFilm.posterUrl, './art.jpg');
    assert.equal(animeFilm.breadcrumbs?.length, 3);
    assert.equal(animeFilm.breadcrumbs?.[1]?.path, '/libraries/lib-movies');

    const series = buildComposerDetailsItem({ id: 'series-002', title: 'Fleischer Classics', kind: 'SERIES', libraryId: 'lib-shows' }, true);
    assert.equal(series.contentKind, 'series');
    assert.equal(series.inWatchlist, true);
    assert.equal(series.seasons?.length, 1);
    assert.equal(series.episodes?.length, 3);
    assert.equal(series.breadcrumbs?.[1]?.path, '/libraries/lib-shows');

    const live = buildComposerDetailsItem({ id: 'live-1', title: 'News 24', kind: 'LIVE' }, false);
    assert.equal(live.contentKind, 'live');
    assert.equal(live.breadcrumbs?.[1]?.path, '/live-tv');
    assert.equal(live.liveSchedule?.length, 2);
  });

  it('opens /libraries/:id collection view on library click, cold deep-link, and Play Featured Title', async () => {
    const root = createMockEventTarget();
    const unbind = bindViewEvents(app, root, () => {});

    await root.dispatch('sbc-select-item', { id: 'lib-movies', item: { id: 'lib-movies', rating: 'LIB' } });
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(app.router.getCurrent().path, '/libraries/lib-movies');

    const created: Array<Record<string, unknown>> = [];
    const viewHost = asHtmlElement({
      innerHTML: '',
      appendChild: (el: Record<string, unknown>) => { created.push(el); return el; },
    });
    Reflect.set(globalThis, 'document', {
      createElement: (tag: string) => ({ tagName: tag.toUpperCase(), setAttribute() {}, appendChild(c: unknown) { return c; } }),
    });

    try {
      CATALOG_VIEW_RENDERERS['library-details']?.({
        app, view: 'library-details',
        route: { path: '/libraries/lib-movies', params: { id: 'lib-movies' }, query: {}, matched: null },
        state: app.store.getState(), viewHost,
      });
      const detailsEl = created.find((e) => e['tagName'] === 'SBC-CONTENT-DETAILS');
      const colItem = detailsEl?.['item'] as { contentKind?: string; collectionItems?: Array<{ id: string }>; breadcrumbs?: Array<{ path?: string }> } | undefined;
      assert.equal(colItem?.contentKind, 'collection');
      assert.equal(colItem?.breadcrumbs?.[1]?.path, '/libraries');
      assert.ok((colItem?.collectionItems?.length ?? 0) > 5, 'Expected multiple movie titles in lib-movies collection');

      // Cold deep-link on a fresh library id not yet selected in store
      created.length = 0;
      CATALOG_VIEW_RENDERERS['library-details']?.({
        app, view: 'library-details',
        route: { path: '/libraries/lib-shows', params: { id: 'lib-shows' }, query: {}, matched: null },
        state: app.store.getState(), viewHost,
      });
      const showsEl = created.find((e) => e['tagName'] === 'SBC-CONTENT-DETAILS');
      const showsCol = showsEl?.['item'] as { contentKind?: string; collectionItems?: Array<{ id: string }> } | undefined;
      assert.equal(showsCol?.contentKind, 'collection');
      assert.ok((showsCol?.collectionItems?.length ?? 0) >= 2);

      // Clicking Play Featured Title on collection plays collectionItems[0].id
      const firstId = colItem?.collectionItems?.[0]?.id;
      assert.ok(firstId);
      await root.dispatch('sbc-details-action', { action: 'play', item: colItem });
      await new Promise((resolve) => setTimeout(resolve, 25));
      assert.equal(app.router.getCurrent().path, `/watch/${firstId}`);
    } finally {
      Reflect.deleteProperty(globalThis, 'document');
      unbind();
    }
  });

  it('renders /browse with panel header, 8 genre filter pills, 3 scale pills, and interactive recycler rail', () => {
    const created: Array<Record<string, unknown>> = [];
    const clickHandlers = new Map<Record<string, unknown>, EventListener>();
    const viewHost = asHtmlElement({
      innerHTML: '',
      appendChild: (el: Record<string, unknown>) => { created.push(el); return el; },
    });

    Reflect.set(globalThis, 'document', {
      createElement: (tag: string) => {
        const node: Record<string, unknown> = {
          tagName: tag.toUpperCase(),
          innerHTML: '',
          setAttribute() {},
          querySelectorAll() { return []; },
          addEventListener(ev: string, fn: EventListener) { if (ev === 'click') clickHandlers.set(node, fn); },
          appendChild(c: unknown) { return c; },
        };
        return node;
      },
    });

    try {
      CATALOG_VIEW_RENDERERS['browse']?.({
        app, view: 'browse',
        route: { path: '/browse', params: {}, query: {}, matched: null },
        state: app.store.getState(), viewHost,
      });
      const rail = created.find((e) => e['tagName'] === 'SBC-RECYCLER-RAIL');
      assert.ok(rail, 'Expected <sbc-recycler-rail> on /browse');
      const initialCount = Array.isArray(rail['items']) ? rail['items'].length : 0;
      assert.ok(initialCount >= 25, `Expected >=25 authentic curated browse titles, got ${initialCount}`);

      const filterRows = created.filter((e) => e['className'] === 'bmsse-filter-row');
      assert.equal(filterRows.length, 2);
      const genreRow = filterRows[0];
      const scaleRow = filterRows[1];
      assert.ok(genreRow && scaleRow);

      const makePillClick = (dataset: Record<string, string>): Event => {
        const ev = new Event('click');
        Object.defineProperty(ev, 'target', { value: { closest: () => ({ dataset }) } });
        return ev;
      };

      clickHandlers.get(genreRow)?.(makePillClick({ category: 'combat' }));
      assert.match(String(rail['titleText']), /^COMBAT \(\d+\)$/);
      assert.ok(Array.isArray(rail['items']) && rail['items'].length > 0 && rail['items'].length < initialCount);

      clickHandlers.get(genreRow)?.(makePillClick({ category: 'all' }));
      clickHandlers.get(scaleRow)?.(makePillClick({ scale: '108' }));
      assert.equal(Array.isArray(rail['items']) ? rail['items'].length : 0, 108);

      clickHandlers.get(scaleRow)?.(makePillClick({ scale: '250' }));
      assert.equal(Array.isArray(rail['items']) ? rail['items'].length : 0, 250);
    } finally {
      Reflect.deleteProperty(globalThis, 'document');
    }
  });

  it('propagates inWatchlist state to sbc-hero and sbc-content-details', async () => {
    const heroId = requireHeroId(selectCatalogState(app.store.getState()).hero);
    const created: Array<Record<string, unknown>> = [];
    const viewHost = asHtmlElement({
      innerHTML: '',
      appendChild: (el: Record<string, unknown>) => { created.push(el); return el; },
    });

    Reflect.set(globalThis, 'document', {
      createElement: (tag: string) => ({ tagName: tag.toUpperCase(), setAttribute() {}, appendChild(c: unknown) { return c; } }),
    });

    try {
      CATALOG_VIEW_RENDERERS['home']?.({ app, view: 'home', route: { path: '/', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
      const firstHero = created.find((e) => e['tagName'] === 'SBC-HERO');
      const initialListed = Boolean(firstHero?.['inWatchlist']);

      await app.toggleWatchlist({ id: heroId, title: 'Hero' });
      created.length = 0;
      CATALOG_VIEW_RENDERERS['details']?.({ app, view: 'details', route: { path: `/items/${heroId}`, params: { id: heroId }, query: {}, matched: null }, state: app.store.getState(), viewHost });
      const detailsEl = created.find((e) => e['tagName'] === 'SBC-CONTENT-DETAILS');
      assert.equal(detailsEl?.['inWatchlist'], !initialListed);
      assert.equal((detailsEl?.['item'] as { inWatchlist?: boolean } | undefined)?.inWatchlist, !initialListed);

      created.length = 0;
      CATALOG_VIEW_RENDERERS['details']?.({ app, view: 'details', route: { path: '/items/series-002', params: { id: 'series-002' }, query: {}, matched: null }, state: app.store.getState(), viewHost });
      const deepDetails = created.find((e) => e['tagName'] === 'SBC-CONTENT-DETAILS');
      assert.equal((deepDetails?.['item'] as { id?: string; contentKind?: string } | undefined)?.id, 'series-002');
      assert.equal((deepDetails?.['item'] as { contentKind?: string } | undefined)?.contentKind, 'series');
    } finally {
      Reflect.deleteProperty(globalThis, 'document');
    }
  });

  it('handles sbc-details-breadcrumb, sbc-autoplay-change, and autoplayNext semantics on sbc-player-ended', async () => {
    const root = createMockEventTarget();
    const unbind = bindViewEvents(app, root, () => {});

    await root.dispatch('sbc-details-breadcrumb', { path: '/browse' });
    assert.equal(app.router.getCurrent().path, '/browse');

    await root.dispatch('sbc-autoplay-change', { autoplayNext: true });
    const afterSettings = app.store.getState();
    assert.equal(afterSettings.settings['autoplayNext'], true);

    const heroId = requireHeroId(selectCatalogState(afterSettings).hero);
    await app.playItem(heroId, { upNextItem: { id: 'series-002', title: 'Next' } });
    const watchPath = app.router.getCurrent().path;

    await root.dispatch('sbc-player-ended', { isLive: false, autoplayNext: false });
    assert.equal(app.router.getCurrent().path, watchPath);

    await app.playItem(heroId, { upNextItem: { id: 'series-002', title: 'Next' } });
    await root.dispatch('sbc-player-ended', { isLive: false, autoplayNext: true });
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(app.router.getCurrent().path, '/watch/series-002');

    unbind();
  });

  it('preserves resolved player duration and tracks across store ticks on the same stream', () => {
    const playerEl = asVideoPlayer({
      playerState: { status: 'playing', positionSec: 5, durationSec: 180, audioTracks: ['en', 'ja'], subtitleTracks: ['off', 'en'], autoplayNext: true },
      loadMedia: async () => {},
    });
    const viewHost = asHtmlElement({ contains: (n: unknown) => n === playerEl });
    const ctx: PlayerMountContext = { el: playerEl, loadedStreamUrl: 'https://cdn.example/video.mp4' };

    renderActiveView({
      app,
      view: 'player',
      route: { path: '/watch/feature-001', params: { id: 'feature-001' }, query: {}, matched: null },
      state: app.store.getState(),
      viewHost,
      playerContext: ctx,
    });

    assert.equal(playerEl.playerState.durationSec, 180);
    assert.deepEqual(playerEl.playerState.audioTracks, ['en', 'ja']);
    assert.deepEqual(playerEl.playerState.subtitleTracks, ['off', 'en']);
    assert.equal(playerEl.playerState.autoplayNext, true);
  });

  it('binds input modality DOM, sets nav profile, normalizes /items/* activePath, and cleans up listeners', () => {
    const docListeners = new Map<string, Set<EventListener>>();
    const docEl = { dataset: {} as Record<string, string>, dir: 'ltr', lang: 'en-US', setAttribute() {}, getAttribute() { return 'dark'; }, style: { setProperty() {} } };
    const navEl: Record<string, unknown> = { setAttribute() {}, items: [], activePath: '/', profile: null, collapsible: false };
    const viewHost = { innerHTML: '', setAttribute() {}, getAttribute() { return ''; }, appendChild(c: unknown) { return c; }, querySelectorAll() { return []; }, querySelector() { return null; } };
    const fakeDoc = {
      documentElement: docEl,
      querySelector() { return null; },
      getElementById() { return null; },
      createElement: (tag: string) => ({ tagName: tag.toUpperCase(), setAttribute() {}, appendChild(c: unknown) { return c; } }),
      addEventListener(type: string, fn: EventListener) {
        const s = docListeners.get(type) ?? new Set<EventListener>();
        s.add(fn);
        docListeners.set(type, s);
      },
      removeEventListener(type: string, fn: EventListener) { docListeners.get(type)?.delete(fn); },
    };
    const root = asHtmlElement({
      innerHTML: '',
      ownerDocument: fakeDoc,
      appendChild(c: unknown) { return c; },
      addEventListener() {},
      removeEventListener() {},
      querySelector(sel: string) {
        if (sel === '#bmsse-nav') return navEl;
        if (sel === '#bmsse-view') return viewHost;
        return null;
      },
    });

    Reflect.set(globalThis, 'document', fakeDoc);
    try {
      const unmount = mountMediaViews(app, root, { windowRef: null });
      assert.equal(docListeners.get('pointerdown')?.size, 1);
      assert.ok(docEl.dataset['inputModality']);
      assert.equal((navEl['profile'] as { path?: string } | null)?.path, '/profiles');

      app.router.navigate('/items/series-002');
      assert.equal(navEl['activePath'], '/browse');

      unmount();
      assert.equal(docListeners.get('pointerdown')?.size, 0);
    } finally {
      Reflect.deleteProperty(globalThis, 'document');
    }
  });

  it('preserves /live-tv nav highlight, skips playhead-only nav writes, and cleanly leaves player to /live-tv and /', async () => {
    const navWrites: string[] = [];
    let navPath = '/';
    const navEl: Record<string, unknown> = {
      setAttribute() {},
      items: [],
      profile: null,
      collapsible: false,
      get activePath() { return navPath; },
      set activePath(v: string) { navWrites.push(v); navPath = v; },
    };
    const mountedChildren: Array<Record<string, unknown>> = [];
    const viewHostAttrs = new Map<string, string>();
    const viewHost = {
      get innerHTML() { return ''; },
      set innerHTML(_v: string) { mountedChildren.length = 0; },
      setAttribute(k: string, v: string) { viewHostAttrs.set(k, v); },
      getAttribute(k: string) { return viewHostAttrs.get(k) ?? ''; },
      contains(n: unknown) { return mountedChildren.includes(n as Record<string, unknown>); },
      appendChild(c: Record<string, unknown>) { mountedChildren.push(c); return c; },
      querySelectorAll() { return []; },
      querySelector(sel: string) {
        const tag = sel.toUpperCase();
        return mountedChildren.find((c) => c['tagName'] === tag) ?? null;
      },
    };
    const fakeDoc = {
      documentElement: { dataset: {} as Record<string, string>, dir: 'ltr', lang: 'en-US', setAttribute() {}, getAttribute() { return 'dark'; }, style: { setProperty() {} } },
      querySelector() { return null; },
      getElementById() { return null; },
      createElement: (tag: string) => ({
        tagName: tag.toUpperCase(),
        setAttribute() {},
        appendChild(c: unknown) { return c; },
        addEventListener() {},
        loadMedia: async () => {},
        stop() {},
      }),
      addEventListener() {},
      removeEventListener() {},
    };
    const root = asHtmlElement({
      innerHTML: '',
      ownerDocument: fakeDoc,
      appendChild(c: unknown) { return c; },
      addEventListener() {},
      removeEventListener() {},
      querySelector(sel: string) {
        if (sel === '#bmsse-nav') return navEl;
        if (sel === '#bmsse-view') return viewHost;
        return null;
      },
    });

    Reflect.set(globalThis, 'document', fakeDoc);
    try {
      const unmount = mountMediaViews(app, root, { windowRef: null });
      app.router.navigate('/live-tv');
      assert.equal(navPath, '/live-tv');

      await app.playNetworkUrl('https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', {
        title: 'Live Test Channel',
        isLive: true,
      });
      assert.equal(navPath, '/live-tv', 'Live TV playback must keep Live TV & EPG highlighted');

      const writesBeforeTicks = navWrites.length;
      app.store.dispatch('PLAYBACK/POSITION', 12);
      app.store.dispatch('PLAYBACK/POSITION', 13);
      app.store.dispatch('PLAYBACK/POSITION', 14);
      assert.equal(navWrites.length, writesBeforeTicks, 'Playhead-only ticks must not re-render shell nav');

      app.router.navigate('/live-tv');
      assert.ok(mountedChildren.some((c) => c['tagName'] === 'SBC-LIVE-TV-GUIDE'), 'Returning to /live-tv must mount <sbc-live-tv-guide>');
      assert.equal(mountedChildren.filter((c) => c['className'] === 'bmsse-panel-header').length, 1);

      app.router.navigate('/');
      assert.ok(mountedChildren.some((c) => c['tagName'] === 'SBC-HERO'), 'Navigating to / from /live-tv must mount <sbc-hero>');

      mountedChildren.length = 0;
      CATALOG_VIEW_RENDERERS['details']?.({
        app, view: 'details',
        route: { path: '/items/ch-101', params: { id: 'ch-101' }, query: {}, matched: null },
        state: app.store.getState(), viewHost: asHtmlElement(viewHost),
      });
      const liveDetails = mountedChildren.find((c) => c['tagName'] === 'SBC-CONTENT-DETAILS');
      const liveItem = liveDetails?.['item'] as { title?: string; contentKind?: string } | undefined;
      assert.equal(liveItem?.contentKind, 'live');
      assert.ok(liveItem?.title && liveItem.title !== 'ch-101', 'Live details must resolve real channel name');

      unmount();
    } finally {
      Reflect.deleteProperty(globalThis, 'document');
    }
  });

  it('preserves authoritative live subtitleTracks=["off"] and authentic Sintel DASH stream in Jellyfin mode', async () => {
    const sintelInfo = await app.backend.playback.resolvePlaybackInfo('feature-001');
    assert.match(sintelInfo.streamUrl, /sintel\/dash\.mpd$/);
    assert.equal(sintelInfo.format, 'dash');

    await app.playNetworkUrl('https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', {
      title: 'OpenLive News 24',
      isLive: true,
    });
    const livePb = app.playback.getState();
    assert.deepEqual(livePb.subtitleTracks, ['off']);

    const playerEl = asVideoPlayer({
      playerState: { status: 'playing', positionSec: 2, durationSec: 0, audioTracks: ['Default'], subtitleTracks: ['off', 'en-US'] },
      loadMedia: async () => {},
    });
    const viewHost = asHtmlElement({ contains: (n: unknown) => n === playerEl, setAttribute() {}, getAttribute() { return 'player'; } });
    const ctx: PlayerMountContext = { el: playerEl, loadedStreamUrl: null };
    renderActiveView({
      app,
      view: 'player',
      route: { path: '/watch/ch-101', params: { id: 'ch-101' }, query: {}, matched: null },
      state: app.store.getState(),
      viewHost,
      playerContext: ctx,
    });
    assert.deepEqual(playerEl.playerState.subtitleTracks, ['off']);

    renderActiveView({
      app,
      view: 'player',
      route: { path: '/watch/ch-101', params: { id: 'ch-101' }, query: {}, matched: null },
      state: app.store.getState(),
      viewHost,
      playerContext: ctx,
    });
    assert.deepEqual(playerEl.playerState.subtitleTracks, ['off']);
  });
});

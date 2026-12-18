import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildNavItems } from '../../routes.ts';
import { renderActiveView, teardownHostVideos } from '../renderActiveView.ts';
import { canAutoplayHeroPreview } from '../renderers/catalogViews.ts';
import { renderPhotosView } from '../renderers/jellyfinViews.ts';

describe('Composer Shadow-DOM LRUD, view reuse & media asset integrity', () => {
  describe('[SPEC-INT-001][SPEC-INT-002] View persistence across store updates', () => {
    it('should reuse mounted sbc-search-view across store updates without clearing innerHTML', () => {
      let innerHtmlClears = 0;
      const searchEl = { tagName: 'SBC-SEARCH-VIEW', query: '', results: [] as unknown[] };
      let mountedAttr: string | null = null;
      const viewHost = {
        getAttribute: (name: string) => (name === 'data-mounted-view' ? mountedAttr : null),
        setAttribute: (name: string, val: string) => { if (name === 'data-mounted-view') mountedAttr = val; },
        querySelector: (sel: string) => (sel === 'sbc-search-view' ? searchEl : null),
        appendChild: () => {},
        set innerHTML(_v: string) { innerHtmlClears += 1; },
      };

      const prevDoc = globalThis.document;
      Reflect.set(globalThis, 'document', { createElement: () => searchEl });

      try {
        const app = { deviceContext: { requiresVirtualKeyboard: false } } as never;
        const route = { path: '/search', params: {}, matched: { view: 'search' } } as never;
        const baseState = { catalog: { query: 'a', searchResults: [{ id: '1', title: 'Sintel' }] } } as never;
        const playerContext = { el: null, loadedStreamUrl: null };

        renderActiveView({ app, view: 'search', route, state: baseState, viewHost: viewHost as never, playerContext });
        assert.equal(innerHtmlClears, 1);

        const nextState = { catalog: { query: 'an', searchResults: [{ id: '2', title: 'Anime' }] } } as never;
        renderActiveView({ app, view: 'search', route, state: nextState, viewHost: viewHost as never, playerContext });
        assert.equal(innerHtmlClears, 1);
        assert.equal(searchEl.results.length, 1);
      } finally {
        Reflect.set(globalThis, 'document', prevDoc);
      }
    });
  });

  describe('[SPEC-VIS-001] Navigation completeness and real media artwork URLs', () => {
    it('should expose /books and /auth in navigation and render real artwork on /photos with zero example.com URLs', () => {
      const nav = buildNavItems(
        { multiLibrary: false, liveTvEpg: true, syncPlay: false, offlineDownloads: false, remoteCast: false, multiProfile: true, serverAdmin: false } as never,
        { t: (k: string) => k },
      );
      assert.ok(nav.some((i) => i.path === '/books'));
      assert.ok(nav.some((i) => i.path === '/auth'));

      const appended: Array<{ photos?: Array<{ url: string }> }> = [];
      const prevDoc = globalThis.document;
      Reflect.set(globalThis, 'document', { createElement: () => ({ photos: [] }) });

      try {
        renderPhotosView({
          app: {} as never,
          view: 'photos',
          route: { path: '/photos', params: {}, matched: null } as never,
          state: {} as never,
          viewHost: { appendChild: (el: { photos?: Array<{ url: string }> }) => appended.push(el) } as never,
        });
        assert.equal(appended.length, 1);
        assert.ok(appended[0]?.photos && appended[0].photos.length >= 2);
        for (const p of appended[0].photos) {
          assert.ok(!p.url.includes('example.com'), `unexpected dead URL: ${p.url}`);
        }
      } finally {
        Reflect.set(globalThis, 'document', prevDoc);
      }
    });
  });

  describe('[SPEC-MED-001] Gated muted hero video preview & clean route-change teardown', () => {
    it('should gate autoplay strictly on !prefersReducedMotion && !lowMemoryMode && !saveData && non-TV', () => {
      assert.equal(canAutoplayHeroPreview({ clientClass: 'browser', prefersReducedMotion: false, lowMemoryMode: false, saveData: false }), true);
      assert.equal(canAutoplayHeroPreview({ clientClass: 'browser', prefersReducedMotion: true }), false);
      assert.equal(canAutoplayHeroPreview({ clientClass: 'browser', lowMemoryMode: true }), false);
      assert.equal(canAutoplayHeroPreview({ clientClass: 'browser', isAnOldDevice: true }), false);
      assert.equal(canAutoplayHeroPreview({ clientClass: 'browser', saveData: true }), false);
      assert.equal(canAutoplayHeroPreview({ clientClass: 'tv' }), false);
      assert.equal(canAutoplayHeroPreview({ clientClass: 'smart-tv' }), false);
      assert.equal(canAutoplayHeroPreview({ clientClass: 'console' }), false);
    });

    it('should suppress hero preview on TV/lowMemory/reducedMotion and release <video> on route change', () => {
      const paused: string[] = [];
      const loaded: string[] = [];
      const heroEls: Array<{
        tagName: string;
        autoplayPreview?: boolean;
        item?: { previewUrl?: string };
        attrs: Map<string, string>;
        setAttribute(k: string, v: string): void;
        shadowRoot?: { querySelectorAll(sel: string): unknown[] };
      }> = [];

      const makeMockVideo = (id: string) => ({
        src: `https://cdn.example.invalid/${id}.mp4`,
        pause() { paused.push(id); },
        removeAttribute() {},
        load() { loaded.push(id); },
      });

      const viewHost = {
        getAttribute: () => null,
        setAttribute: () => {},
        querySelector: () => null,
        querySelectorAll: (sel: string) => (sel === 'sbc-hero' ? heroEls : []),
        appendChild: (el: (typeof heroEls)[number]) => { if (el.tagName === 'SBC-HERO') heroEls.push(el); },
        set innerHTML(_v: string) { heroEls.length = 0; },
      };

      const prevDoc = globalThis.document;
      const prevWin = globalThis.window;
      Reflect.set(globalThis, 'document', {
        createElement: (tag: string) => {
          const attrs = new Map<string, string>();
          return {
            tagName: tag.toUpperCase(),
            attrs,
            setAttribute(k: string, v: string) { attrs.set(k, v); },
            shadowRoot: tag === 'sbc-hero' ? { querySelectorAll: () => [makeMockVideo('hero-vid')] } : undefined,
          };
        },
      });
      Reflect.set(globalThis, 'window', { matchMedia: () => ({ matches: false }) });

      try {
        const state = { catalog: { hero: { id: 'feature-001', title: 'Sintel', previewUrl: 'https://cdn.example.invalid/sintel.mp4' }, rails: [] } } as never;
        const route = { path: '/', params: {}, matched: { view: 'home' } } as never;
        const playerContext = { el: null, loadedStreamUrl: null };

        // 1. Desktop browser with normal motion & memory -> preview enabled
        renderActiveView({
          app: { deviceContext: { clientClass: 'browser', isAnOldDevice: false }, featureFlags: { getAll: () => ({}) } } as never,
          view: 'home', route, state, viewHost: viewHost as never, playerContext,
        });
        assert.equal(heroEls[0]?.autoplayPreview, true);
        assert.equal(heroEls[0]?.item?.previewUrl, 'https://cdn.example.invalid/sintel.mp4');
        assert.equal(heroEls[0]?.attrs.get('data-preview-gated'), 'enabled');

        // 2. Route change to /browse -> deterministically tears down hero <video>
        renderActiveView({
          app: { deviceContext: { clientClass: 'browser', isAnOldDevice: false }, featureFlags: { getAll: () => ({}) } } as never,
          view: 'browse', route: { path: '/browse', params: {}, matched: { view: 'browse' } } as never, state, viewHost: viewHost as never, playerContext,
        });
        assert.deepEqual(paused, ['hero-vid']);
        assert.deepEqual(loaded, ['hero-vid']);

        // 3. Smart TV & lowMemoryMode & reducedMotion -> suppressed
        renderActiveView({
          app: { deviceContext: { clientClass: 'smart-tv', isAnOldDevice: false }, featureFlags: { getAll: () => ({}) } } as never,
          view: 'home', route, state, viewHost: viewHost as never, playerContext,
        });
        assert.equal(heroEls[0]?.autoplayPreview, false);
        assert.equal(heroEls[0]?.item?.previewUrl, undefined);
        assert.equal(heroEls[0]?.attrs.get('data-preview-gated'), 'suppressed');

        renderActiveView({
          app: { deviceContext: { clientClass: 'browser', isAnOldDevice: false }, featureFlags: { getAll: () => ({ lowMemoryMode: true }) } } as never,
          view: 'home', route, state, viewHost: viewHost as never, playerContext,
        });
        assert.equal(heroEls[0]?.autoplayPreview, false);
        assert.equal(heroEls[0]?.item?.previewUrl, undefined);

        Reflect.set(globalThis, 'window', { matchMedia: () => ({ matches: true }) });
        renderActiveView({
          app: { deviceContext: { clientClass: 'browser', isAnOldDevice: false }, featureFlags: { getAll: () => ({}) } } as never,
          view: 'home', route, state, viewHost: viewHost as never, playerContext,
        });
        assert.equal(heroEls[0]?.autoplayPreview, false);
        assert.equal(heroEls[0]?.item?.previewUrl, undefined);

        teardownHostVideos(null);
      } finally {
        Reflect.set(globalThis, 'document', prevDoc);
        Reflect.set(globalThis, 'window', prevWin);
      }
    });
  });
});

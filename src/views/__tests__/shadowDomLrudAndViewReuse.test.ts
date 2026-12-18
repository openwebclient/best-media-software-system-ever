import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildNavItems } from '../../routes.ts';
import { renderActiveView } from '../renderActiveView.ts';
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
});

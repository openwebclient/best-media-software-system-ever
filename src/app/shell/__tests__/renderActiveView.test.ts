import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import type { SbcVideoPlayer } from '@openwebclient/ui-player';
import { selectCatalogFromStore, selectStoreState } from '#selectors';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture, isRecord, requireHeroId } from '#test-fixtures';
import type { ComposerApp } from '#types';
import { clearViewRendererCacheForTests, registerEagerViewRenderers } from '../../composerRoutes.ts';
import { renderActiveView } from '../renderActiveView.ts';
import type { PlayerMountContext } from "#types";

function isHtmlElement(v: unknown): v is HTMLElement {
  return isRecord(v);
}

function isVideoPlayer(v: unknown): v is SbcVideoPlayer & { tagName: string; loadedRequests: unknown[] } {
  return isRecord(v);
}

describe('renderActiveView', () => {
  it('should mount <sbc-error-screen> with ERR_NOT_FOUND when route view is unknown', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();

    const created: Array<Record<string, unknown>> = [];
    const prevDoc = globalThis.document;
    Reflect.set(globalThis, 'document', {
      createElement: (tag: string) => {
        const el: Record<string, unknown> = { tagName: tag.toUpperCase(), setAttribute: () => {}, appendChild: () => el };
        created.push(el);
        return el;
      },
    });

    try {
      const host: unknown = Object.assign(new EventTarget(), {
        tagName: 'SECTION', innerHTML: '', setAttribute: () => {}, getAttribute: () => null,
        querySelector: () => null, querySelectorAll: () => [], appendChild: (c: unknown) => c,
      });
      assert.ok(isHtmlElement(host));

      const ctx: PlayerMountContext = { el: null, loadedStreamUrl: null };
      const mounted = renderActiveView({
        app, view: 'does-not-exist',
        route: { path: '/missing', params: {}, query: {}, matched: null },
        state: selectStoreState(app.store), viewHost: host, playerContext: ctx,
      });
      assert.equal(mounted, true);
      assert.equal(created[0]?.['tagName'], 'SBC-ERROR-SCREEN');
      const errInfo = created[0]?.['errorInfo'];
      assert.equal(isRecord(errInfo) ? errInfo['code'] : undefined, 'ERR-ROUTE-404');
    } finally {
      Reflect.set(globalThis, 'document', prevDoc);
    }
  });

  it('[SPEC-INT-002] should reuse mounted sbc-search-view across store updates without clearing innerHTML', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();

    let innerHtmlClears = 0;
    const searchEl = { tagName: 'SBC-SEARCH-VIEW', query: '', results: [] as unknown[] };
    let mountedAttr: string | null = null;
    const viewHost: unknown = {
      getAttribute: (name: string) => (name === 'data-mounted-view' ? mountedAttr : null),
      setAttribute: (name: string, val: string) => { if (name === 'data-mounted-view') mountedAttr = val; },
      querySelector: (sel: string) => (sel === 'sbc-search-view' ? searchEl : null),
      querySelectorAll: () => [],
      appendChild: () => {},
      set innerHTML(_v: string) { innerHtmlClears += 1; },
    };
    assert.ok(isHtmlElement(viewHost));

    const prevDoc = globalThis.document;
    Reflect.set(globalThis, 'document', { createElement: (tag: string) => (tag === 'sbc-search-view' ? searchEl : { tagName: tag.toUpperCase() }) });
    try {
      const route = { path: '/search', params: {}, query: {}, matched: { path: '/search', view: 'search' } };
      const playerContext: PlayerMountContext = { el: null, loadedStreamUrl: null };

      const baseState = selectStoreState(app.store);
      const baseCatalog = selectCatalogFromStore(app.store);

      renderActiveView({
        app, view: 'search', route, viewHost, playerContext,
        state: { ...baseState, catalog: { ...baseCatalog, query: 'a', searchResults: [{ id: '1', title: 'Sintel' }] } },
      });
      assert.equal(innerHtmlClears, 1);

      renderActiveView({
        app, view: 'search', route, viewHost, playerContext,
        state: { ...baseState, catalog: { ...baseCatalog, query: 'an', searchResults: [{ id: '2', title: 'Anime' }] } },
      });
      assert.equal(innerHtmlClears, 1);
      assert.equal(searchEl.results.length, 1);
    } finally {
      Reflect.set(globalThis, 'document', prevDoc);
    }
  });

  it('should mount <sbc-video-player> once per streamUrl, reuse it, and call stopPlayback() when leaving player view', async () => {
    const baseApp = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await baseApp.boot();

    let stopCalls = 0;
    const app: ComposerApp = { ...baseApp, stopPlayback: async () => { stopCalls += 1; return { status: 'idle' }; } };
    const heroId = requireHeroId(selectCatalogFromStore(app.store).hero);
    await app.playItem(heroId);

    const children: Array<Record<string, unknown>> = [];
    const viewHost: unknown = {
      innerHTML: '',
      contains: (n: unknown) => children.some((c) => c === n),
      appendChild: (el: Record<string, unknown>) => { children.push(el); return el; },
      setAttribute: () => {},
      getAttribute: () => null,
      querySelectorAll: () => [],
    };
    assert.ok(isHtmlElement(viewHost));

    const prevDoc = globalThis.document;
    Reflect.set(globalThis, 'document', {
      createElement: (tag: string) => {
        const requests: unknown[] = [];
        const el: Record<string, unknown> = {
          tagName: tag.toUpperCase(),
          setAttribute: () => {},
          appendChild: (c: unknown) => c,
        };
        if (tag === 'sbc-video-player') {
          el['loadedRequests'] = requests;
          el['loadMedia'] = async (req: unknown) => { requests.push(req); };
        }
        return el;
      },
    });

    try {
      const ctx: PlayerMountContext = { el: null, loadedStreamUrl: null };
      const route = { path: `/player/${heroId}`, params: { id: heroId }, query: {}, matched: null };
      renderActiveView({ app, view: 'player', route, state: app.store.getState(), viewHost, playerContext: ctx });
      assert.ok(isVideoPlayer(ctx.el));
      assert.equal(ctx.el.tagName, 'SBC-VIDEO-PLAYER');
      assert.equal(ctx.el.loadedRequests.length, 1);

      renderActiveView({ app, view: 'player', route, state: app.store.getState(), viewHost, playerContext: ctx });
      assert.equal(ctx.el.loadedRequests.length, 1);

      renderActiveView({
        app, view: 'history', route: { path: '/history', params: {}, query: {}, matched: null },
        state: app.store.getState(), viewHost, playerContext: ctx,
      });
      assert.equal(stopCalls, 1);
      assert.equal(ctx.el, null);
    } finally {
      Reflect.set(globalThis, 'document', prevDoc);
    }
  });

  it('[SPEC-MED-001] should suppress hero preview on TV/lowMemory/reducedMotion and release hero <video> on route change', async () => {
    const baseApp = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await baseApp.boot();

    const paused: string[] = [];
    const loaded: string[] = [];
    const heroEls: Array<{ tagName: string; autoplayPreview?: boolean; item?: { previewUrl?: string }; attrs: Map<string, string> }> = [];
    const viewHost: unknown = {
      getAttribute: () => null,
      setAttribute: () => {},
      querySelector: () => null,
      querySelectorAll: (sel: string) => (sel === 'sbc-hero' ? heroEls : []),
      appendChild: (el: (typeof heroEls)[number]) => { if (el.tagName === 'SBC-HERO') heroEls.push(el); return el; },
      set innerHTML(_v: string) { heroEls.length = 0; },
    };
    assert.ok(isHtmlElement(viewHost));

    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    Reflect.set(globalThis, 'document', {
      createElement: (tag: string) => {
        const attrs = new Map<string, string>();
        return {
          tagName: tag.toUpperCase(), attrs,
          setAttribute(k: string, v: string) { attrs.set(k, v); },
          shadowRoot: tag === 'sbc-hero' ? { querySelectorAll: () => [{ pause() { paused.push('hero-vid'); }, removeAttribute() {}, load() { loaded.push('hero-vid'); } }] } : undefined,
        };
      },
    });
    Reflect.set(globalThis, 'window', { matchMedia: () => ({ matches: false }) });

    try {
      const state = { ...selectStoreState(baseApp.store), catalog: { ...selectCatalogFromStore(baseApp.store), hero: { id: 'feature-001', title: 'Sintel', previewUrl: 'https://cdn.example.invalid/sintel.mp4' }, rails: [] } };
      const route = { path: '/', params: {}, query: {}, matched: { path: '/', view: 'home' } };
      const ctx: PlayerMountContext = { el: null, loadedStreamUrl: null };

      const desktopApp: ComposerApp = { ...baseApp, deviceContext: { ...baseApp.deviceContext, clientClass: 'browser', isAnOldDevice: false }, featureFlags: { ...baseApp.featureFlags, getAll: () => ({}) } };
      renderActiveView({ app: desktopApp, view: 'home', route, state, viewHost, playerContext: ctx });
      assert.equal(heroEls[0]?.autoplayPreview, true);
      assert.equal(heroEls[0]?.item?.previewUrl, 'https://cdn.example.invalid/sintel.mp4');
      assert.equal(heroEls[0]?.attrs.get('data-preview-gated'), 'enabled');

      renderActiveView({ app: desktopApp, view: 'browse', route: { path: '/browse', params: {}, query: {}, matched: { path: '/browse', view: 'browse' } }, state, viewHost, playerContext: ctx });
      assert.deepEqual(paused, ['hero-vid']);
      assert.deepEqual(loaded, ['hero-vid']);

      const tvApp: ComposerApp = { ...baseApp, deviceContext: { ...baseApp.deviceContext, clientClass: 'smart-tv', isAnOldDevice: false }, featureFlags: { ...baseApp.featureFlags, getAll: () => ({}) } };
      renderActiveView({ app: tvApp, view: 'home', route, state, viewHost, playerContext: ctx });
      assert.equal(heroEls[0]?.autoplayPreview, false);
      assert.equal(heroEls[0]?.item?.previewUrl, undefined);

      const lowMemApp: ComposerApp = { ...desktopApp, featureFlags: { ...baseApp.featureFlags, getAll: () => ({ lowMemoryMode: true }) } };
      renderActiveView({ app: lowMemApp, view: 'home', route, state, viewHost, playerContext: ctx });
      assert.equal(heroEls[0]?.autoplayPreview, false);

      Reflect.set(globalThis, 'window', { matchMedia: () => ({ matches: true }) });
      renderActiveView({ app: desktopApp, view: 'home', route, state, viewHost, playerContext: ctx });
      assert.equal(heroEls[0]?.autoplayPreview, false);
    } finally {
      Reflect.set(globalThis, 'document', prevDoc);
      Reflect.set(globalThis, 'window', prevWin);
    }
  });

  it('guards async lazy route renders against stale out-of-order navigation', async () => {
    clearViewRendererCacheForTests();
    const baseApp = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await baseApp.boot();
    clearViewRendererCacheForTests();

    const prevDoc = globalThis.document;
    const mountedViews: string[] = [];
    const viewHost: unknown = {
      innerHTML: '',
      getAttribute: () => null,
      setAttribute: (_name: string, val: string) => { mountedViews.push(val); },
      querySelector: () => null,
      querySelectorAll: () => [],
      appendChild: (el: unknown) => el,
    };
    assert.ok(isHtmlElement(viewHost));
    Reflect.set(globalThis, 'document', {
      createElement: (tag: string) => ({ tagName: tag.toUpperCase(), setAttribute: () => {}, appendChild: () => {}, shadowRoot: undefined }),
    });

    try {
      const state = selectStoreState(baseApp.store);
      const ctx: PlayerMountContext = { el: null, loadedStreamUrl: null };
      renderActiveView({ app: baseApp, view: 'admin', route: { path: '/admin', params: {}, query: {}, matched: { path: '/admin', view: 'admin' } }, state, viewHost, playerContext: ctx });
      registerEagerViewRenderers({ browse: () => { mountedViews.push('sync-browse'); } });
      renderActiveView({ app: baseApp, view: 'browse', route: { path: '/browse', params: {}, query: {}, matched: { path: '/browse', view: 'browse' } }, state, viewHost, playerContext: ctx });

      await new Promise((r) => setTimeout(r, 25));
      assert.ok(mountedViews.includes('sync-browse'));
      assert.equal(mountedViews.filter((v) => v === 'admin').length, 1);
    } finally {
      clearViewRendererCacheForTests();
      Reflect.set(globalThis, 'document', prevDoc);
    }
  });
});

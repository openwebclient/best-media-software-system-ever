import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture, isRecord } from '#test-fixtures';
import type { ComposerApp } from '#types';
import { bindViewEvents } from '../../src/app/controllers/bindViewEvents.ts';
import { mountMediaViews } from '../../src/app/shell/mountMediaViews.ts';
import { renderLibraryView } from '../../src/routes/library/libraryView.ts';

function isHtmlElement(v: unknown): v is HTMLElement {
  return isRecord(v);
}

function createMockEventTarget() {
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  return {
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
      const ev = new CustomEvent(type, { detail });
      for (const fn of listeners.get(type) ?? []) {
        if (typeof fn === 'function') await fn(ev);
        else await fn.handleEvent(ev);
      }
    },
  };
}

describe('0.1.19 UX Adoption Multi-Layer Integration', () => {
  let app: ComposerApp;

  beforeEach(async () => {
    app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await app.boot();
  });

  it('opens /library/:id on library selection, cold deep-links, and plays lead title', async () => {
    const root = createMockEventTarget();
    const unbind = bindViewEvents(app, root, () => {});

    await root.dispatch('sbc-select-item', { id: 'lib-movies', item: { id: 'lib-movies', rating: 'LIB' } });
    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(app.router.getCurrent().path, '/library/lib-movies');

    const created: Array<Record<string, unknown>> = [];
    const viewHost: unknown = { innerHTML: '', appendChild: (el: Record<string, unknown>) => { created.push(el); return el; } };
    assert.ok(isHtmlElement(viewHost));

    Reflect.set(globalThis, 'document', {
      createElement: (tag: string) => ({ tagName: tag.toUpperCase(), setAttribute() {}, appendChild(c: unknown) { return c; } }),
    });

    try {
      renderLibraryView({
        app, view: 'library',
        route: { path: '/library/lib-movies', params: { id: 'lib-movies' }, query: {}, matched: null },
        state: app.store.getState(), viewHost,
      });
      const colItem = created.find((e) => e['tagName'] === 'SBC-CONTENT-DETAILS')?.['item'];
      assert.ok(isRecord(colItem) && colItem['contentKind'] === 'collection');
      const items = Array.isArray(colItem['collectionItems']) ? colItem['collectionItems'] : [];
      assert.ok(items.length > 5);

      created.length = 0;
      renderLibraryView({
        app, view: 'library',
        route: { path: '/library/lib-shows', params: { id: 'lib-shows' }, query: {}, matched: null },
        state: app.store.getState(), viewHost,
      });
      const showsCol = created.find((e) => e['tagName'] === 'SBC-CONTENT-DETAILS')?.['item'];
      assert.ok(isRecord(showsCol) && showsCol['contentKind'] === 'collection');
      assert.ok(Array.isArray(showsCol['collectionItems']) && showsCol['collectionItems'].length >= 2);

      const first = items[0];
      const firstId = isRecord(first) && typeof first['id'] === 'string' ? first['id'] : '';
      assert.ok(firstId);
      await root.dispatch('sbc-details-action', { action: 'play', item: colItem });
      await new Promise((resolve) => setTimeout(resolve, 25));
      assert.equal(app.router.getCurrent().path, `/player/${firstId}`);
    } finally {
      Reflect.deleteProperty(globalThis, 'document');
      unbind();
    }
  });

  it('binds input modality, keeps /live-tv nav highlighted across playback, skips playhead ticks, and leaves cleanly to /', async () => {
    const docListeners = new Map<string, Set<EventListener>>();
    const navWrites: string[] = [];
    let navPath = '/';
    const navEl: Record<string, unknown> = {
      setAttribute() {}, items: [], profile: null, collapsible: false,
      get activePath() { return navPath; },
      set activePath(v: string) { navWrites.push(v); navPath = v; },
    };
    const mountedChildren: Array<Record<string, unknown>> = [];
    const viewHostAttrs = new Map<string, string>();
    const viewHost = {
      children: mountedChildren,
      get innerHTML() { return ''; },
      set innerHTML(_v: string) { mountedChildren.length = 0; },
      setAttribute(k: string, v: string) { viewHostAttrs.set(k, v); },
      getAttribute(k: string) { return viewHostAttrs.get(k) ?? ''; },
      contains: (n: unknown) => mountedChildren.some((c) => c === n),
      appendChild(c: Record<string, unknown>) { mountedChildren.push(c); return c; },
      querySelectorAll: () => [],
      querySelector: (sel: string) => mountedChildren.find((c) => c['tagName'] === sel.toUpperCase()) ?? null,
    };
    const docEl = { dataset: {} as Record<string, string>, dir: 'ltr', lang: 'en-US', setAttribute() {}, getAttribute() { return 'dark'; }, style: { setProperty() {} } };
    const fakeDoc = {
      documentElement: docEl,
      querySelector: () => null,
      getElementById: () => null,
      createElement: (tag: string) => {
        const el: Record<string, unknown> = {
          tagName: tag.toUpperCase(),
          setAttribute() {},
          hasAttribute: () => false,
          remove: () => {
            const idx = mountedChildren.indexOf(el);
            if (idx >= 0) mountedChildren.splice(idx, 1);
          },
          appendChild(c: unknown) { return c; },
          addEventListener() {},
          loadMedia: async () => {},
          stop() {},
        };
        return el;
      },
      addEventListener(type: string, fn: EventListener) { const s = docListeners.get(type) ?? new Set<EventListener>(); s.add(fn); docListeners.set(type, s); },
      removeEventListener(type: string, fn: EventListener) { docListeners.get(type)?.delete(fn); },
    };
    const root: unknown = {
      innerHTML: '', ownerDocument: fakeDoc, appendChild(c: unknown) { return c; },
      addEventListener() {}, removeEventListener() {},
      querySelector(sel: string) { return sel === '#bmsse-nav' ? navEl : (sel === '#bmsse-view' ? viewHost : null); },
    };
    assert.ok(isHtmlElement(root));

    Reflect.set(globalThis, 'document', fakeDoc);
    try {
      const unmount = mountMediaViews(app, root, { windowRef: null });
      assert.equal(docListeners.get('pointerdown')?.size, 1);
      assert.ok(docEl.dataset['inputModality']);
      assert.equal(isRecord(navEl['profile']) ? navEl['profile']['path'] : undefined, '/profiles');

      app.router.navigate('/details/series-002');
      assert.equal(navPath, '/browse');

      app.router.navigate('/live-tv');
      assert.equal(navPath, '/live-tv');
      await app.playNetworkUrl('https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', { title: 'Live Test Channel', isLive: true });
      assert.equal(navPath, '/live-tv');

      const writesBeforeTicks = navWrites.length;
      app.store.dispatch('PLAYBACK/POSITION', 12);
      app.store.dispatch('PLAYBACK/POSITION', 13);
      assert.equal(navWrites.length, writesBeforeTicks);

      app.router.navigate('/live-tv');
      assert.ok(mountedChildren.some((c) => c['tagName'] === 'SBC-LIVE-TV-GUIDE'));
      assert.equal(mountedChildren.filter((c) => c['className'] === 'bmsse-panel-header').length, 1);

      app.router.navigate('/');
      assert.ok(mountedChildren.some((c) => c['tagName'] === 'SBC-HERO'));

      unmount();
      assert.equal(docListeners.get('pointerdown')?.size, 0);

      const sintelInfo = await app.backend.playback.resolvePlaybackInfo('feature-001');
      assert.match(sintelInfo.streamUrl, /sintel\/dash\.mpd$/);
      assert.equal(sintelInfo.format, 'dash');
    } finally {
      Reflect.deleteProperty(globalThis, 'document');
    }
  });
});

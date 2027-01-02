import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { selectCatalogFromStore, selectStoreState } from '#selectors';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture, isRecord, requireHeroId } from '#test-fixtures';
import { VIEW_RENDERERS, type ComposerViewId } from '../routes.ts';

function isHtmlElement(v: unknown): v is HTMLElement {
  return isRecord(v) && typeof v['appendChild'] === 'function';
}

describe('renderers index (VIEW_RENDERERS)', () => {
  it('should register and render custom sbc-* elements for all 38 route views', async () => {
    const expectedViews: ReadonlyArray<ComposerViewId> = [
      'home', 'browse', 'libraries', 'library', 'details', 'player', 'open-media', 'comics',
      'live-tv', 'live-countdown', 'end-slate', 'search', 'calendar', 'lists', 'watchlist',
      'history', 'community', 'syncplay', 'music', 'photos', 'downloads', 'cast', 'profiles',
      'profile-customize', 'servers', 'plans', 'settings', 'admin', 'wizard', 'metadata',
      'auth', 'migration', 'soft-register', 'tos', 'force-update', 'session-expired',
      'onboarding', 'error',
    ];
    for (const viewName of expectedViews) {
      assert.equal(typeof VIEW_RENDERERS[viewName], 'function', `missing renderer for ${viewName}`);
    }

    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await app.boot();

    const hero = selectCatalogFromStore(app.store).hero;
    const heroId = requireHeroId(hero);
    const heroTitle = typeof hero?.['title'] === 'string' ? hero['title'] : 'Hero';
    app.store.dispatch('HISTORY/RECORD', { id: heroId, title: heroTitle, kind: 'MOVIE', rating: 'PG' });
    const state = selectStoreState(app.store);

    const prevDoc = globalThis.document;
    Reflect.set(globalThis, 'document', {
      createElement: (tag: string) => ({
        tagName: tag.toUpperCase(),
        innerHTML: '',
        setAttribute() {},
        removeAttribute() {},
        querySelector() { return null; },
        querySelectorAll() { return []; },
        addEventListener() {},
        appendChild(c: unknown) { return c; },
      }),
    });

    try {
      for (const [viewName, renderer] of Object.entries(VIEW_RENDERERS)) {
        assert.ok(renderer);
        const children: Array<{ tagName: string }> = [];
        const viewHost: unknown = {
          innerHTML: '',
          contains: () => false,
          setAttribute() {},
          removeAttribute() {},
          querySelector() { return null; },
          querySelectorAll() { return []; },
          appendChild: (el: { tagName: string }) => { children.push(el); return el; },
        };
        assert.ok(isHtmlElement(viewHost));

        renderer({ app, view: viewName, route: { path: `/${viewName}`, params: { id: heroId }, query: {}, matched: null }, state, viewHost, playerContext: { el: null, loadedStreamUrl: null } });
        if (viewName === 'servers') { assert.equal(app.router.getCurrent().path, '/settings'); continue; }
        assert.ok(children.length >= 1, `Expected renderer "${viewName}" to append at least one custom element`);
        assert.ok(children.some((c) => c.tagName.startsWith('SBC-')), `Expected renderer "${viewName}" to mount an sbc-* element`);
      }
    } finally {
      Reflect.set(globalThis, 'document', prevDoc);
    }
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { selectPlaybackState } from '#selectors';
import { createMediaApp } from '../createMediaApp.ts';
import { createTargetConfigFixture } from '../../__tests__/fixtures.ts';

function createRouterRuntime(initial: { protocol: string; pathname: string; search?: string; hash?: string }) {
  const location = {
    protocol: initial.protocol,
    pathname: initial.pathname,
    search: initial.search ?? '',
    hash: initial.hash ?? '',
  };
  const pushed: Array<string | URL | null | undefined> = [];
  const replaced: Array<string | URL | null | undefined> = [];
  const listeners = new Map<string, Set<() => void>>();
  const runtime = {
    location,
    history: {
      pushState(_data: unknown, _unused: string, url?: string | URL | null) { pushed.push(url); },
      replaceState(_data: unknown, _unused: string, url?: string | URL | null) { replaced.push(url); },
    },
    addEventListener(type: string, listener: () => void) {
      const set = listeners.get(type) ?? new Set<() => void>();
      set.add(listener);
      listeners.set(type, set);
    },
    removeEventListener(type: string, listener: () => void) {
      listeners.get(type)?.delete(listener);
    },
    dispatch(type: string) {
      for (const listener of listeners.get(type) ?? []) listener();
    },
    listenerCount(type: string) {
      return listeners.get(type)?.size ?? 0;
    },
  };
  return { runtime, location, pushed, replaced, dispatch: runtime.dispatch, listenerCount: runtime.listenerCount };
}

describe('createMediaApp composition root', () => {
  it('should reject missing targetConfig.targetId with TypeError', () => {
    assert.throws(() => createMediaApp(), TypeError);
    assert.throws(() => createMediaApp({}), /targetId/);
  });

  it('should boot, emit boot stages, resolve static assets, and tear down cleanly', async () => {
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture({ targetId: 'tizen' }),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: { location: { protocol: 'file:', pathname: '/app/index.html', hash: '#/' } },
    });

    const handle = await app.boot();
    assert.ok(app.getBootStages().some((s) => s['stage'] === 'ready'));
    assert.equal(app.resolveAsset('/artwork/sintel.jpg'), './artwork/sintel.jpg');
    handle.stop();
  });

  it('resolves direct /details/:id routes under preview base paths and navigates across /library/:id and /live-tv', async () => {
    const mock = createRouterRuntime({ protocol: 'https:', pathname: '/previews/pr-42/details/series-002', search: '?tab=episodes' });
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: mock.runtime,
    });
    const handle = await app.boot();

    const route = app.router.getCurrent();
    assert.equal(app.router.basePath, '/previews/pr-42');
    assert.equal(route.path, '/details/series-002');
    assert.equal(route.matched?.view, 'details');
    assert.equal(route.params['id'], 'series-002');
    assert.equal(route.query['tab'], 'episodes');

    app.router.navigate('/library/lib-movies');
    assert.equal(app.router.getCurrent().matched?.view, 'library');
    assert.equal(app.router.getCurrent().params['id'], 'lib-movies');
    assert.deepEqual(mock.pushed, ['/previews/pr-42/library/lib-movies']);

    app.router.navigate('/live-tv', { replace: true });
    assert.equal(app.router.getCurrent().matched?.view, 'live-tv');
    assert.deepEqual(mock.replaced, ['/previews/pr-42/live-tv']);

    handle.stop();
    assert.equal(mock.listenerCount('popstate'), 0);
  });

  it('hydrates a direct /watch/:id player alias through the shared router lifecycle', async () => {
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/watch/ep-201' } },
    });

    const handle = await app.boot();
    assert.equal(app.router.getCurrent().matched?.view, 'player');
    assert.equal(app.router.getCurrent().params['id'], 'ep-201');
    assert.equal(app.router.getCurrent().path, '/player/ep-201');
    const playback = selectPlaybackState(app.playback);
    assert.equal(playback.item?.id, 'ep-201');
    assert.ok(typeof playback.streamUrl === 'string' && playback.streamUrl.length > 0);
    handle.stop();
  });

  it('resolves popstate navigation and cleans up the shared router listener on stop', async () => {
    const mock = createRouterRuntime({ protocol: 'https:', pathname: '/browse' });
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: mock.runtime,
    });
    const handle = await app.boot();
    const seen: string[] = [];
    const unsubscribe = app.router.subscribe((state) => seen.push(state.path));

    assert.equal(app.router.getCurrent().matched?.view, 'browse');
    assert.equal(mock.listenerCount('popstate'), 1);

    mock.location.pathname = '/live-tv';
    mock.dispatch('popstate');
    assert.equal(app.router.getCurrent().path, '/live-tv');
    assert.equal(app.router.getCurrent().matched?.view, 'live-tv');

    mock.location.pathname = '/details/series-002';
    mock.dispatch('popstate');
    assert.equal(app.router.getCurrent().path, '/details/series-002');
    assert.equal(app.router.getCurrent().params['id'], 'series-002');
    assert.deepEqual(seen, ['/live-tv', '/details/series-002']);

    unsubscribe();
    handle.stop();
    assert.equal(mock.listenerCount('popstate'), 0);
  });

  it('resolves packaged file:// hash routes and hashchange listeners with cleanup', async () => {
    const mock = createRouterRuntime({ protocol: 'file:', pathname: '/opt/tv/index.html', hash: '#/live-tv' });
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture({ targetId: 'tizen' }),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: mock.runtime,
    });
    const handle = await app.boot();
    assert.equal(app.router.packaged, true);
    assert.equal(app.router.historyMode, 'hash');
    assert.equal(app.router.getCurrent().path, '/live-tv');
    assert.equal(app.router.getCurrent().matched?.view, 'live-tv');
    assert.equal(mock.listenerCount('hashchange'), 1);
    assert.equal(mock.listenerCount('popstate'), 0);

    mock.location.hash = '#/player/ep-201';
    mock.dispatch('hashchange');
    assert.equal(app.router.getCurrent().path, '/player/ep-201');
    assert.equal(app.router.getCurrent().matched?.view, 'player');
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert.equal(selectPlaybackState(app.playback).item?.id, 'ep-201');

    handle.stop();
    assert.equal(mock.listenerCount('hashchange'), 0);
  });

  it('exposes an idempotent BootDisposable dispose() handle alongside stop()', async () => {
    const mock = createRouterRuntime({ protocol: 'https:', pathname: '/browse' });
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: mock.runtime,
    });
    const handle = await app.boot();
    assert.equal(mock.listenerCount('popstate'), 1);

    await handle.dispose();
    assert.equal(mock.listenerCount('popstate'), 0);
    await handle.dispose();
    handle.stop();
    assert.equal(mock.listenerCount('popstate'), 0);
  });
});

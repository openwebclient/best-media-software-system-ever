import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { createTargetConfigFixture } from '../../__tests__/fixtures.mjs';
import { createMediaApp } from '../../createMediaApp.ts';
import { bindViewEvents } from '../bindViewEvents.ts';
import { mountMediaViews } from '../mountMediaViews.ts';
import { renderActiveView } from '../renderActiveView.ts';
import { renderAdminView } from '../renderers/ecosystemViews.ts';
import { VIEW_RENDERERS } from '../renderers/index.ts';

function createMockElement(tagName, ownerDocument = null) {
  const listeners = new Map();
  const attrs = new Map();
  const children = [];
  let _innerHTML = '';

  const el = {
    tagName: tagName.toUpperCase(),
    ownerDocument,
    children,
    listeners,
    attrs,
    textContent: '',
    value: 'jellyfin',
    get innerHTML() {
      return _innerHTML;
    },
    set innerHTML(val) {
      _innerHTML = String(val);
      children.length = 0;
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
    contains(node) {
      return children.includes(node);
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    getAttribute(k) {
      return attrs.get(k) ?? null;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    async dispatch(type, detail = {}) {
      for (const fn of listeners.get(type) || []) {
        await fn({ type, detail, target: el });
      }
    },
    querySelectorAll() {
      return [];
    },
    querySelector(selector) {
      return this._slots?.[selector] ?? null;
    },
  };
  return el;
}

function createMockMountHost(includeBackendSelect = true) {
  const documentElement = { dir: 'ltr', lang: 'en-US' };
  const doc = {
    documentElement,
    createElement(tag) {
      const el = createMockElement(tag, doc);
      if (tag === 'sbc-video-player') {
        el.loadedRequests = [];
        el.loadMedia = async (req) => {
          el.loadedRequests.push(req);
        };
      }
      return el;
    },
  };

  const slots = {
    '#bmsse-nav': createMockElement('sbc-side-nav', doc),
    '#bmsse-notifs': createMockElement('sbc-notification-center', doc),
    '#bmsse-view': createMockElement('section', doc),
    '#bmsse-audio-bar': createMockElement('sbc-audio-mini-player', doc),
    '#diagnostics': createMockElement('pre', doc),
    '#bmsse-devtools': includeBackendSelect ? createMockElement('sbc-devtools-overlay', doc) : null,
  };

  const root = createMockElement('div', doc);
  root._slots = slots;

  const windowListeners = new Map();
  const windowRef = {
    listeners: windowListeners,
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, new Set());
      windowListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      windowListeners.get(type)?.delete(fn);
    },
    dispatch(type, event) {
      for (const fn of windowListeners.get(type) || []) {
        fn(event);
      }
    },
  };

  return { doc, root, slots, windowRef };
}

describe('DOM Mounting, DevTools/Automation Bridge, Active View Switching & All Route Renderers', () => {
  let app;
  let tracked;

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

  describe('mountMediaViews and mountDevToolsAndAutomation', () => {
    it('should throw TypeError when rootContainer is missing', () => {
      assert.throws(() => mountMediaViews(app, null), TypeError);
    });

    it('should mount shell markup, sync RTL/diagnostics, wire backend switcher & remote keys, and clean up symmetrically on unmount', () => {
      const { doc, root, slots, windowRef } = createMockMountHost(true);
      globalThis.document = doc;
      const switched = [];

      try {
        const unmount = mountMediaViews(app, root, {
          onSwitchBackend: (mode) => switched.push(mode),
          windowRef,
        });

        assert.ok(root.innerHTML.includes('bmsse-devtools'));
        assert.equal(root.innerHTML.includes('<select'), false);
        assert.ok(Array.isArray(slots['#bmsse-nav'].items) && slots['#bmsse-nav'].items.length > 0);
        assert.equal(slots['#bmsse-nav'].activePath, '/');
        assert.ok(JSON.parse(slots['#diagnostics'].textContent).backendId === app.backend.id);

        // Backend DI switcher callback via LRUD-safe DevTools CustomEvent
        void root.dispatch('sbc-devtools-source-change', { flavor: 'ott' });
        assert.deepEqual(switched, ['ott']);

        // Keyboard navigation: directional keys + Back returns from sub-route to /
        app.router.navigate('/browse');
        assert.equal(slots['#bmsse-nav'].activePath, '/browse');
        windowRef.dispatch('keydown', { key: 'ArrowDown', keyCode: 40 });
        windowRef.dispatch('keydown', { key: 'Escape', keyCode: 27 });
        assert.equal(app.router.getCurrent().path, '/');

        // Locale RTL sync to documentElement
        app.setLocale('ar-SA');
        assert.equal(doc.documentElement.dir, 'rtl');
        assert.equal(doc.documentElement.lang, 'ar-SA');

        // DevTools overlay + ring-buffer cap (>20 events) + flag toggle + automation bridge
        const overlay = slots['#bmsse-devtools'] || root.children.find((c) => c.tagName === 'SBC-DEVTOOLS-OVERLAY');
        assert.ok(overlay, 'Expected sbc-devtools-overlay to be mounted');
        for (let i = 0; i < 25; i += 1) {
          app.eventBus.emit('test:ping', { seq: i });
        }
        assert.equal(overlay.snapshot.recentEvents.length, 20);

        void root.dispatch('sbc-devtools-flag-toggle', { key: 'skipIntro', value: false });
        assert.equal(app.featureFlags.getAll().skipIntro, false);

        const bridge = globalThis.__OPENCLIENT_AUTOMATION__;
        assert.ok(bridge, 'Expected automation bridge to be installed');
        assert.equal(bridge.getRoute(), '/');
        assert.equal(typeof bridge.getPlaybackMetrics().status, 'string');
        assert.equal(bridge.getFeatureFlags().skipIntro, false);
        assert.equal(bridge.getFocusedId(), app.inputManager.getFocusedId());
        bridge.dispatchRemoteKey('ArrowRight', 39);

        // Teardown removes all listeners and uninstalls automation bridge
        unmount();
        assert.equal(windowRef.listeners.get('keydown')?.size ?? 0, 0);
        assert.equal(root.listeners.get('sbc-devtools-source-change')?.size ?? 0, 0);
        assert.equal(root.listeners.get('sbc-devtools-flag-toggle')?.size ?? 0, 0);
        assert.equal(globalThis.__OPENCLIENT_AUTOMATION__, undefined);
      } finally {
        delete globalThis.document;
        delete globalThis.__OPENCLIENT_AUTOMATION__;
      }
    });

    it('should omit backendOptions in DevTools snapshot when onSwitchBackend is not provided', () => {
      const { doc, root, windowRef } = createMockMountHost(false);
      globalThis.document = doc;
      try {
        const unmount = mountMediaViews(app, root, { windowRef });
        const overlay = root.children.find((c) => c.tagName === 'SBC-DEVTOOLS-OVERLAY');
        assert.equal(overlay?.snapshot?.backendOptions, undefined);
        unmount();
      } finally {
        delete globalThis.document;
      }
    });
  });

  describe('renderActiveView and all VIEW_RENDERERS', () => {
    it('should mount <sbc-video-player> once per distinct streamUrl, reuse it on re-render, and render fallback error screen for unknown routes', async () => {
      const { doc } = createMockMountHost(false);
      globalThis.document = doc;
      try {
        const viewHost = createMockElement('section', doc);
        const playerContext = { el: null, loadedStreamUrl: null };
        const hero = app.store.getState().catalog.hero;
        await app.playItem(hero.id);

        renderActiveView({
          app,
          view: 'player',
          route: { path: `/watch/${hero.id}`, params: { id: hero.id }, query: {} },
          state: app.store.getState(),
          viewHost,
          playerContext,
        });
        assert.equal(playerContext.el.tagName, 'SBC-VIDEO-PLAYER');
        assert.equal(playerContext.el.loadedRequests.length, 1);

        // Second render with same streamUrl should reuse element without reloading media
        renderActiveView({
          app,
          view: 'player',
          route: { path: `/watch/${hero.id}`, params: { id: hero.id }, query: {} },
          state: app.store.getState(),
          viewHost,
          playerContext,
        });
        assert.equal(playerContext.el.loadedRequests.length, 1);

        // Unknown route falls back to <sbc-error-screen> with ERR_NOT_FOUND
        renderActiveView({
          app,
          view: 'nonexistent-view',
          route: { path: '/missing', params: {}, query: {} },
          state: app.store.getState(),
          viewHost,
          playerContext,
        });
        assert.equal(playerContext.el, null);
        assert.equal(viewHost.children[0].tagName, 'SBC-ERROR-SCREEN');
        assert.equal(viewHost.children[0].errorInfo.code, 'ERR_NOT_FOUND');
      } finally {
        delete globalThis.document;
      }
    });

    it('should render concrete custom elements for every registered route renderer across catalog, ecosystem, jellyfin, lifecycle, and consumer-web views', () => {
      const { doc } = createMockMountHost(false);
      globalThis.document = doc;
      try {
        // Seed watchHistory so renderHistoryView exercises item mapping too
        const hero = app.store.getState().catalog.hero;
        app.store.dispatch('HISTORY/RECORD', { id: hero.id, title: hero.title, kind: 'MOVIE', rating: 'PG' });
        const state = app.store.getState();
        const viewNames = Object.keys(VIEW_RENDERERS);
        for (const viewName of viewNames) {
          const viewHost = createMockElement('section', doc);
          VIEW_RENDERERS[viewName]({
            app,
            view: viewName,
            route: { path: `/${viewName}`, params: { id: state.catalog.hero?.id || 'item-1' }, query: {} },
            state,
            viewHost,
          });
          assert.ok(
            viewHost.children.length >= 1,
            `Expected renderer "${viewName}" to append at least one custom element`,
          );
          assert.ok(
            viewHost.children.some((c) => c.tagName.startsWith('SBC-')),
            `Expected renderer "${viewName}" to render an sbc-* component, got ${viewHost.children.map((c) => c.tagName).join(', ')}`,
          );
        }

        // Also test standalone renderAdminView, live-countdown fallback, and auth mode for OTT backend
        const adminHost = createMockElement('section', doc);
        renderAdminView({
          app,
          view: 'admin',
          route: { path: '/admin', params: {}, query: {} },
          state,
          viewHost: adminHost,
        });
        assert.equal(adminHost.children[0].tagName, 'SBC-ADMIN-DASHBOARD');
        const emptyHost = createMockElement('section', doc);
        VIEW_RENDERERS['live-countdown']({
          app,
          view: 'live-countdown',
          route: { path: '/live/unknown', params: { id: 'unknown' }, query: {} },
          state: { ...state, liveTv: { channels: [], programs: [], timers: [] } },
          viewHost: emptyHost,
        });
        assert.equal(emptyHost.children[0].eventInfo.id, 'live-default');

        const ottHost = createMockElement('section', doc);
        const ottApp = {
          ...app,
          backend: { ...app.backend, flavor: 'ott', capabilities: { ...app.backend.capabilities, quickConnect: false } },
        };
        VIEW_RENDERERS.auth({
          app: ottApp,
          view: 'auth',
          route: { path: '/auth', params: {}, query: {} },
          state,
          viewHost: ottHost,
        });
        assert.equal(ottHost.children[0].getAttribute('mode'), 'email');
      } finally {
        delete globalThis.document;
      }
    });
  });

  describe('comprehensive DOM event delegation across all event binders', () => {
    it('should dispatch hero, player, search, livetv, syncplay, audio, download, cast, admin, profile, jellyfin, and lifecycle events cleanly', async () => {
      const root = createMockElement('div');
      let renders = 0;
      let taskRan = false;
      let keyCreated = false;
      let keyRevoked = false;
      let metaSaved = false;
      let metaIdentified = false;
      let collCreated = false;
      let exitCalled = false;

      const wiredApp = {
        ...app,
        deviceContext: {
          ...app.deviceContext,
          exitAppCallback: () => { exitCalled = true; },
        },
        backend: {
          ...app.backend,
          adminExtended: {
            runScheduledTask: async () => { taskRan = true; },
            createApiKey: async () => { keyCreated = true; },
            revokeApiKey: async () => { keyRevoked = true; },
          },
          metadata: {
            updateItem: async () => { metaSaved = true; },
            identifyItem: async () => { metaIdentified = true; },
            createCollection: async () => { collCreated = true; },
          },
        },
        serverRegistry: {
          ...app.serverRegistry,
          pingServer: async () => ({ serverName: 'Home NAS', version: '10.10.2' }),
        },
      };

      const unbind = bindViewEvents(wiredApp, root, () => { renders += 1; });
      const hero = app.store.getState().catalog.hero;

      // Core catalog, navigation, search, settings, error recovery, notifications
      await root.dispatch('sbc-navigate', { path: '/browse' });
      assert.equal(app.router.getCurrent().path, '/browse');

      await root.dispatch('sbc-hero-action', { action: 'details', item: hero });
      await root.dispatch('sbc-hero-action', { action: 'watchlist', item: hero });
      await root.dispatch('sbc-hero-action', { action: 'play', item: hero });
      await root.dispatch('sbc-select-item', { id: hero.id });
      await root.dispatch('sbc-details-action', { action: 'watchlist', item: hero });
      await root.dispatch('sbc-details-action', { action: 'play', item: hero });

      // Episode selection & play-next chaining
      const ep1 = { id: hero.id, title: 'Ep 1', kind: 'EPISODE', durationSec: 1200 };
      const ep2 = { id: hero.id, title: 'Ep 2', kind: 'EPISODE', durationSec: 1200 };
      await root.dispatch('sbc-select-episode', { item: { id: 'ser-1', episodes: [ep1, ep2] }, episode: ep1 });

      // Player controls, timeupdate, play-next, endslate actions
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
      await root.dispatch('sbc-endslate-action', { action: 'replay', item: hero });
      await root.dispatch('sbc-endslate-action', { action: 'select-similar', id: hero.id });

      await root.dispatch('sbc-search', { query: 'Star' });
      await root.dispatch('sbc-setting-change', { key: 'appLanguage', value: 'ar-SA' });
      await root.dispatch('sbc-privacy-action', { action: 'clear-watch-history' });
      await root.dispatch('sbc-error-recovery', { action: 'reauth' });
      assert.equal(app.router.getCurrent().path, '/auth');
      await root.dispatch('sbc-dismiss-notification', { id: 'n-1' });

      // Ecosystem events: Live TV, SyncPlay, Audio, Downloads, Cast, Admin, Profiles, Auth
      const timer = await app.scheduleRecording({ programId: 'p1', channelId: 'ch1', name: 'Live' });
      await root.dispatch('sbc-livetv-action', { action: 'tune', channelId: hero.id });
      await root.dispatch('sbc-livetv-action', { action: 'record', programId: 'p2', channelId: 'ch1', name: 'Late' });
      await root.dispatch('sbc-livetv-action', { action: 'cancel-timer', timerId: timer.id });

      await root.dispatch('sbc-syncplay-action', { action: 'create' });
      const groupId = app.syncPlay.getState().groups?.[0]?.id || 'grp-1';
      await root.dispatch('sbc-syncplay-action', { action: 'join', groupId });
      await root.dispatch('sbc-syncplay-action', { action: 'play' });
      await root.dispatch('sbc-syncplay-action', { action: 'pause' });
      await root.dispatch('sbc-syncplay-action', { action: 'leave' });

      await root.dispatch('sbc-audio-action', { command: 'toggle-play' });
      await root.dispatch('sbc-audio-action', { command: 'next' });
      await root.dispatch('sbc-audio-action', { command: 'prev' });
      await root.dispatch('sbc-audio-action', { command: 'shuffle' });
      await root.dispatch('sbc-audio-action', { command: 'repeat' });

      await root.dispatch('sbc-download-action', { action: 'remove', itemId: hero.id });

      const castSessionId = app.cast.getState().sessions?.[0]?.id || 'cast-1';
      await root.dispatch('sbc-cast-action', { action: 'select', sessionId: castSessionId });
      await root.dispatch('sbc-cast-action', { action: 'command', sessionId: castSessionId, command: 'pause' });

      await root.dispatch('sbc-admin-action', { action: 'refresh-library' });
      await root.dispatch('sbc-profile-manage', { action: 'create', profile: { id: 'p-new', name: 'New' } });
      await root.dispatch('sbc-profile-manage', { action: 'select', profileId: 'p-new' });
      await root.dispatch('sbc-profile-manage', { action: 'remove', profileId: 'p-new' });
      await root.dispatch('sbc-auth-submit', { mode: 'email', email: 'user@example.com', password: 'pw' });

      // Jellyfin extended events: reader close, admin console extended actions, servers add/remove, metadata actions
      await root.dispatch('sbc-reader-close', {});
      assert.equal(app.router.getCurrent().path, '/libraries');
      await root.dispatch('sbc-admin-console-action', { action: 'run-task', id: 'scan' });
      await root.dispatch('sbc-admin-console-action', { action: 'create-api-key', value: 'ci-bot' });
      await root.dispatch('sbc-admin-console-action', { action: 'revoke-api-key', id: 'key-1' });
      await root.dispatch('sbc-admin-console-action', { action: 'custom-noop' });
      await root.dispatch('sbc-server-action', { action: 'add', serverId: 'nas-1', url: 'http://nas.local:8096' });
      await root.dispatch('sbc-server-action', { action: 'remove', serverId: 'nas-1' });
      await root.dispatch('sbc-metadata-action', { action: 'save', id: hero.id, title: 'Updated' });
      await root.dispatch('sbc-metadata-action', { action: 'identify', id: hero.id, title: 'Match' });
      await root.dispatch('sbc-metadata-action', { action: 'create-collection', id: hero.id, collectionName: 'Sci-Fi' });

      // Lifecycle edge paths: exit-app, profile delete & welcome-complete
      await root.dispatch('sbc-compliance-action', { kind: 'force-update', action: 'exit-app' });
      await app.upsertProfile({ id: 'p-del', name: 'Delete Me' });
      await root.dispatch('sbc-profile-customize', { action: 'delete', profileId: 'p-del' });
      await root.dispatch('sbc-profile-customize', { action: 'welcome-complete' });
      await new Promise((resolve) => setTimeout(resolve, 10));

      assert.equal(taskRan, true);
      assert.equal(keyCreated, true);
      assert.equal(keyRevoked, true);
      assert.equal(metaSaved, true);
      assert.equal(metaIdentified, true);
      assert.equal(collCreated, true);
      assert.equal(exitCalled, true);
      assert.ok(renders > 20);
      assert.ok(tracked.includes('livetv:tune'));
      assert.ok(tracked.includes('syncplay:create'));
      assert.ok(tracked.includes('audio:command'));
      assert.ok(tracked.includes('downloads:remove'));
      assert.ok(tracked.includes('cast:command'));

      unbind();
      for (const set of root.listeners.values()) {
        assert.equal(set.size, 0, 'Expected all delegated listeners to be removed cleanly on unbind()');
      }
    });
  });
});

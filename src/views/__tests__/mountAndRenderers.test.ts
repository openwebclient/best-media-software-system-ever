import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  createInMemoryBackendAdapter,
  type SbcVideoPlayer,
} from 'shared-browser-client-components';
import type { ComposerApp } from '../../types.ts';
import {
  assertRecord,
  assertString,
  createTargetConfigFixture,
  isRecord,
  requireHeroId,
} from '../../__tests__/fixtures.ts';
import { createMediaApp } from '../../createMediaApp.ts';
import { bindViewEvents } from '../bindViewEvents.ts';
import { mountMediaViews } from '../mountMediaViews.ts';
import { renderActiveView, type PlayerMountContext } from '../renderActiveView.ts';
import { renderAdminView } from '../renderers/ecosystemViews.ts';
import { VIEW_RENDERERS } from '../renderers/index.ts';

interface MockDocument {
  documentElement: {
    dir: string;
    lang: string;
    attrs: Map<string, string>;
    getAttribute(k: string): string | null;
    setAttribute(k: string, v: string): void;
  };
  createElement(tag: string): MockElement;
}

interface MockElement extends EventTarget {
  tagName: string;
  ownerDocument: MockDocument | null;
  children: MockElement[];
  listeners: Map<string, Set<EventListenerOrEventListenerObject>>;
  attrs: Map<string, string>;
  textContent: string;
  value: string;
  innerHTML: string;
  open?: boolean;
  utilityState?: { enabled?: boolean; themeMode?: string; inspectorOpen?: boolean; devToolsOpen?: boolean };
  _slots?: Record<string, MockElement | null>;
  loadedRequests?: unknown[];
  loadMedia?: (req: unknown) => Promise<void>;
  items?: unknown[];
  activePath?: string;
  snapshot?: {
    recentEvents?: unknown[];
    backendOptions?: unknown;
    [key: string]: unknown;
  };
  errorInfo?: { code?: string; [key: string]: unknown };
  eventInfo?: { id?: string; [key: string]: unknown };
  appendChild(child: MockElement): MockElement;
  contains(node: unknown): boolean;
  setAttribute(k: string, v: unknown): void;
  getAttribute(k: string): string | null;
  dispatch(type: string, detail?: Record<string, unknown>): Promise<void>;
  querySelectorAll(): MockElement[];
  querySelector(selector: string): MockElement | null;
}

interface AutomationBridgeHandle {
  getRoute(): string;
  getPlaybackMetrics(): { status: string };
  getFeatureFlags(): Record<string, unknown>;
  getFocusedId(): string | null;
  dispatchRemoteKey(key: string, keyCode: number): void;
}

function isHtmlElement(value: unknown): value is HTMLElement {
  return isRecord(value) && typeof value['tagName'] === 'string';
}

function asHtmlElement(el: object): HTMLElement {
  if (!isHtmlElement(el)) throw new TypeError('Expected mock HTMLElement');
  return el;
}

function isAutomationBridge(value: unknown): value is AutomationBridgeHandle {
  return isRecord(value) && typeof value['getRoute'] === 'function';
}

function isMockVideoPlayer(el: SbcVideoPlayer | null): el is SbcVideoPlayer & {
  tagName: string;
  loadedRequests: unknown[];
} {
  return isRecord(el) && Array.isArray(el['loadedRequests']);
}

function createMockElement(tagName: string, ownerDocument: MockDocument | null = null): MockElement {
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  const attrs = new Map<string, string>();
  const children: MockElement[] = [];
  let _innerHTML = '';

  const el: MockElement = {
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
    set innerHTML(val: string) {
      _innerHTML = String(val);
      children.length = 0;
    },
    appendChild(child: MockElement) {
      children.push(child);
      return child;
    },
    contains(node: unknown) {
      return children.some((child) => child === node);
    },
    setAttribute(k: string, v: unknown) {
      attrs.set(k, String(v));
    },
    getAttribute(k: string) {
      return attrs.get(k) ?? null;
    },
    addEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (!fn) return;
      const existing = listeners.get(type) ?? new Set<EventListenerOrEventListenerObject>();
      existing.add(fn);
      listeners.set(type, existing);
    },
    removeEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (!fn) return;
      listeners.get(type)?.delete(fn);
    },
    dispatchEvent(_event: Event) {
      return true;
    },
    async dispatch(type: string, detail: Record<string, unknown> = {}) {
      const event = new CustomEvent(type, { detail });
      for (const fn of listeners.get(type) ?? []) {
        if (typeof fn === 'function') {
          await fn(event);
        } else {
          await fn.handleEvent(event);
        }
      }
    },
    querySelectorAll() {
      return [];
    },
    querySelector(selector: string) {
      return el._slots?.[selector] ?? null;
    },
  };
  return el;
}

function createMockMountHost(includeBackendSelect = true) {
  const docAttrs = new Map<string, string>();
  const documentElement = {
    dir: 'ltr',
    lang: 'en-US',
    attrs: docAttrs,
    getAttribute(k: string) { return docAttrs.get(k) ?? null; },
    setAttribute(k: string, v: string) { docAttrs.set(k, String(v)); },
  };
  const doc: MockDocument = {
    documentElement,
    createElement(tag: string) {
      const el = createMockElement(tag, doc);
      if (tag === 'sbc-video-player') {
        const requests: unknown[] = [];
        el.loadedRequests = requests;
        el.loadMedia = async (req: unknown) => {
          requests.push(req);
        };
      }
      return el;
    },
  };

  const navSlot = createMockElement('sbc-side-nav', doc);
  const notifsSlot = createMockElement('sbc-notification-center', doc);
  const viewSlot = createMockElement('section', doc);
  const audioSlot = createMockElement('sbc-audio-mini-player', doc);
  const diagSlot = createMockElement('pre', doc);
  const inspectorSlot = createMockElement('sbc-layout-inspector', doc);
  const devtoolsSlot = includeBackendSelect ? createMockElement('sbc-devtools-overlay', doc) : null;

  const slots = {
    '#bmsse-nav': navSlot,
    '#bmsse-notifs': notifsSlot,
    '#bmsse-view': viewSlot,
    '#bmsse-audio-bar': audioSlot,
    '#diagnostics': diagSlot,
    '#bmsse-layout-inspector': inspectorSlot,
    '#bmsse-devtools': devtoolsSlot,
  };

  const root = createMockElement('div', doc);
  root._slots = slots;

  const windowListeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  const windowRef = {
    listeners: windowListeners,
    addEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (!fn) return;
      const existing = windowListeners.get(type) ?? new Set<EventListenerOrEventListenerObject>();
      existing.add(fn);
      windowListeners.set(type, existing);
    },
    removeEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (!fn) return;
      windowListeners.get(type)?.delete(fn);
    },
    dispatch(type: string, event: { key: string; keyCode: number }) {
      const synthetic = new Event(type);
      Reflect.set(synthetic, 'key', event.key);
      Reflect.set(synthetic, 'keyCode', event.keyCode);
      for (const fn of windowListeners.get(type) ?? []) {
        if (typeof fn === 'function') {
          fn(synthetic);
        } else {
          fn.handleEvent(synthetic);
        }
      }
    },
  };

  return { doc, root, slots, windowRef };
}

describe('DOM Mounting, DevTools/Automation Bridge, Active View Switching & All Route Renderers', () => {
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

  describe('mountMediaViews and mountDevToolsAndAutomation', () => {
    it('should throw TypeError when rootContainer is missing', () => {
      assert.throws(() => mountMediaViews(app, null), TypeError);
    });

    it('should mount shell markup, sync RTL/diagnostics, wire backend switcher & remote keys, and clean up symmetrically on unmount', () => {
      const { doc, root, slots, windowRef } = createMockMountHost(true);
      Reflect.set(globalThis, 'document', doc);
      const switched: string[] = [];

      try {
        const unmount = mountMediaViews(app, asHtmlElement(root), {
          onSwitchBackend: (mode) => switched.push(mode),
          windowRef,
        });

        assert.ok(root.innerHTML.includes('bmsse-devtools'));
        assert.equal(root.innerHTML.includes('<select'), false);
        assert.ok(Array.isArray(slots['#bmsse-nav'].items) && slots['#bmsse-nav'].items.length > 0);
        assert.equal(slots['#bmsse-nav'].activePath, '/');
        const diagJson = assertRecord(JSON.parse(slots['#diagnostics'].textContent));
        assert.ok(diagJson['backendId'] === app.backend.id);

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
        assert.equal(overlay.snapshot?.recentEvents?.length, 20);

        void root.dispatch('sbc-devtools-flag-toggle', { key: 'skipIntro', value: false });
        assert.equal(app.featureFlags.getAll()['skipIntro'], false);

        const rawBridge = Reflect.get(globalThis, '__OPENCLIENT_AUTOMATION__');
        assert.ok(isAutomationBridge(rawBridge), 'Expected automation bridge to be installed');
        assert.equal(rawBridge.getRoute(), '/');
        assert.equal(typeof rawBridge.getPlaybackMetrics().status, 'string');
        assert.equal(rawBridge.getFeatureFlags()['skipIntro'], false);
        assert.equal(rawBridge.getFocusedId(), app.inputManager.getFocusedId());
        rawBridge.dispatchRemoteKey('ArrowRight', 39);

        // Teardown removes all listeners and uninstalls automation bridge
        unmount();
        assert.equal(windowRef.listeners.get('keydown')?.size ?? 0, 0);
        assert.equal(root.listeners.get('sbc-devtools-source-change')?.size ?? 0, 0);
        assert.equal(root.listeners.get('sbc-devtools-flag-toggle')?.size ?? 0, 0);
        assert.equal(Reflect.get(globalThis, '__OPENCLIENT_AUTOMATION__'), undefined);
      } finally {
        Reflect.deleteProperty(globalThis, 'document');
        Reflect.deleteProperty(globalThis, '__OPENCLIENT_AUTOMATION__');
      }
    });

    it('should omit backendOptions in DevTools snapshot when onSwitchBackend is not provided', () => {
      const { doc, root, windowRef } = createMockMountHost(false);
      Reflect.set(globalThis, 'document', doc);
      try {
        const unmount = mountMediaViews(app, asHtmlElement(root), { windowRef });
        const overlay = root.children.find((c) => c.tagName === 'SBC-DEVTOOLS-OVERLAY');
        assert.equal(overlay?.snapshot?.backendOptions, undefined);
        unmount();
      } finally {
        Reflect.deleteProperty(globalThis, 'document');
      }
    });

    it('[SPEC-VIS-004] should wire <sbc-side-nav> Lab utility menu (theme, inspector, devtools), flip data-theme, persist to localStorage, and clean up symmetrically', async () => {
      const { doc, root, slots, windowRef } = createMockMountHost(true);
      const stored = new Map<string, string>();
      const prevStorage = Reflect.get(globalThis, 'localStorage');
      Reflect.set(globalThis, 'document', doc);
      Reflect.set(globalThis, 'localStorage', {
        getItem: (k: string) => stored.get(k) ?? null,
        setItem: (k: string, v: string) => { stored.set(k, String(v)); },
      });

      try {
        const unmount = mountMediaViews(app, asHtmlElement(root), { windowRef });
        assert.match(root.innerHTML, /id="bmsse-layout-inspector"[^>]*hide-trigger/);
        assert.equal(doc.documentElement.getAttribute('data-theme'), 'dark');
        assert.equal(slots['#bmsse-nav'].utilityState?.enabled, true);
        assert.equal(slots['#bmsse-nav'].utilityState?.themeMode, 'dark');

        await root.dispatch('sbc-nav-utility', { action: 'toggle-theme' });
        assert.equal(doc.documentElement.getAttribute('data-theme'), 'light');
        assert.equal(stored.get('openclient-theme'), 'light');
        assert.equal(slots['#bmsse-nav'].utilityState?.themeMode, 'light');

        await root.dispatch('sbc-nav-utility', { action: 'toggle-theme' });
        assert.equal(doc.documentElement.getAttribute('data-theme'), 'dark');
        assert.equal(stored.get('openclient-theme'), 'dark');

        await root.dispatch('sbc-nav-utility', { action: 'toggle-inspector' });
        assert.equal(slots['#bmsse-layout-inspector'].open, true);
        await root.dispatch('sbc-nav-utility', { action: 'toggle-devtools' });
        assert.equal(slots['#bmsse-layout-inspector'].open, false);

        unmount();
        assert.equal(root.listeners.get('sbc-nav-utility')?.size ?? 0, 0);

        const indexHtml = await fs.readFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../public/index.html'), 'utf8');
        const initScriptIdx = indexHtml.indexOf("localStorage.getItem('openclient-theme')");
        const styleIdx = indexHtml.indexOf('<style>');
        assert.ok(initScriptIdx > 0 && styleIdx > initScriptIdx, 'Zero-FOUC theme init script must execute before <style> paints');
        assert.match(indexHtml, /:root\[data-theme="light"\]/);
        assert.match(indexHtml, /:root\[data-theme="light"\] sbc-video-player/);
      } finally {
        Reflect.deleteProperty(globalThis, 'document');
        if (prevStorage === undefined) Reflect.deleteProperty(globalThis, 'localStorage');
        else Reflect.set(globalThis, 'localStorage', prevStorage);
      }
    });
  });

  describe('renderActiveView and all VIEW_RENDERERS', () => {
    it('should mount <sbc-video-player> once per distinct streamUrl, reuse it on re-render, and render fallback error screen for unknown routes', async () => {
      const { doc } = createMockMountHost(false);
      Reflect.set(globalThis, 'document', doc);
      try {
        const viewHost = createMockElement('section', doc);
        const playerContext: PlayerMountContext = { el: null, loadedStreamUrl: null };
        const initialState = app.store.getState();
        const heroId = requireHeroId(initialState.catalog.hero);
        await app.playItem(heroId);

        renderActiveView({
          app,
          view: 'player',
          route: { path: `/watch/${heroId}`, params: { id: heroId }, query: {}, matched: null },
          state: app.store.getState(),
          viewHost: asHtmlElement(viewHost),
          playerContext,
        });
        assert.ok(isMockVideoPlayer(playerContext.el));
        assert.equal(playerContext.el.tagName, 'SBC-VIDEO-PLAYER');
        assert.equal(playerContext.el.loadedRequests.length, 1);

        // Second render with same streamUrl should reuse element without reloading media
        renderActiveView({
          app,
          view: 'player',
          route: { path: `/watch/${heroId}`, params: { id: heroId }, query: {}, matched: null },
          state: app.store.getState(),
          viewHost: asHtmlElement(viewHost),
          playerContext,
        });
        assert.ok(isMockVideoPlayer(playerContext.el));
        assert.equal(playerContext.el.loadedRequests.length, 1);

        // Unknown route falls back to <sbc-error-screen> with ERR_NOT_FOUND
        renderActiveView({
          app,
          view: 'nonexistent-view',
          route: { path: '/missing', params: {}, query: {}, matched: null },
          state: app.store.getState(),
          viewHost: asHtmlElement(viewHost),
          playerContext,
        });
        assert.equal(playerContext.el, null);
        assert.equal(viewHost.children[0]?.tagName, 'SBC-ERROR-SCREEN');
        assert.equal(viewHost.children[0]?.errorInfo?.code, 'ERR_NOT_FOUND');
      } finally {
        Reflect.deleteProperty(globalThis, 'document');
      }
    });

    it('should render concrete custom elements for every registered route renderer across catalog, ecosystem, jellyfin, lifecycle, and consumer-web views', () => {
      const { doc } = createMockMountHost(false);
      Reflect.set(globalThis, 'document', doc);
      try {
        // Seed watchHistory so renderHistoryView exercises item mapping too
        const initialState = app.store.getState();
        const hero = initialState.catalog.hero;
        const heroId = requireHeroId(hero);
        const heroTitle = typeof hero?.['title'] === 'string' ? hero['title'] : 'Hero';
        app.store.dispatch('HISTORY/RECORD', { id: heroId, title: heroTitle, kind: 'MOVIE', rating: 'PG' });
        const state = app.store.getState();
        const viewNames = Object.keys(VIEW_RENDERERS);
        for (const viewName of viewNames) {
          const renderer = VIEW_RENDERERS[viewName];
          assert.ok(renderer, `Expected renderer for ${viewName}`);
          const viewHost = createMockElement('section', doc);
          renderer({
            app,
            view: viewName,
            route: { path: `/${viewName}`, params: { id: heroId }, query: {}, matched: null },
            state,
            viewHost: asHtmlElement(viewHost),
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
          route: { path: '/admin', params: {}, query: {}, matched: null },
          state,
          viewHost: asHtmlElement(adminHost),
        });
        assert.equal(adminHost.children[0]?.tagName, 'SBC-ADMIN-DASHBOARD');

        const emptyHost = createMockElement('section', doc);
        const liveCountdownRenderer = VIEW_RENDERERS['live-countdown'];
        assert.ok(liveCountdownRenderer);
        liveCountdownRenderer({
          app,
          view: 'live-countdown',
          route: { path: '/live/unknown', params: { id: 'unknown' }, query: {}, matched: null },
          state: { ...state, liveTv: { channels: [], programs: [], timers: [] } },
          viewHost: asHtmlElement(emptyHost),
        });
        assert.equal(emptyHost.children[0]?.eventInfo?.id, 'live-default');

        const ottHost = createMockElement('section', doc);
        const ottApp: ComposerApp = {
          ...app,
          backend: { ...app.backend, flavor: 'ott', capabilities: { ...app.backend.capabilities, quickConnect: false } },
        };
        const authRenderer = VIEW_RENDERERS['auth'];
        assert.ok(authRenderer);
        authRenderer({
          app: ottApp,
          view: 'auth',
          route: { path: '/auth', params: {}, query: {}, matched: null },
          state,
          viewHost: asHtmlElement(ottHost),
        });
        assert.equal(ottHost.children[0]?.getAttribute('mode'), 'email');
      } finally {
        Reflect.deleteProperty(globalThis, 'document');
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

      const wiredApp: ComposerApp = {
        ...app,
        deviceContext: {
          ...app.deviceContext,
          exitAppCallback: () => {
            exitCalled = true;
            return { exited: true, reason: 'test' };
          },
        },
        backend: {
          ...app.backend,
          adminExtended: {
            listUsers: async () => [],
            listScheduledTasks: async () => [],
            runScheduledTask: async (taskId: string) => { taskRan = true; return { started: true, taskId }; },
            listApiKeys: async () => [],
            createApiKey: async (appName: string) => { keyCreated = true; return { created: true, appName }; },
            revokeApiKey: async (key: string) => { keyRevoked = true; return { revoked: true, key }; },
            listServerLogs: async () => [],
          },
          metadata: {
            updateItem: async (itemId: string) => { metaSaved = true; return { updated: true, itemId }; },
            identifyItem: async () => { metaIdentified = true; return []; },
            createCollection: async (name: string) => { collCreated = true; return { name }; },
          },
        },
        serverRegistry: {
          ...app.serverRegistry,
          pingServer: async (url: string) => ({ ok: true, url, serverName: 'Home NAS', version: '10.10.2' }),
        },
      };

      const unbind = bindViewEvents(wiredApp, root, () => { renders += 1; });
      const currentState = app.store.getState();
      const hero = currentState.catalog.hero;
      const heroId = requireHeroId(hero);

      // Core catalog, navigation, search, settings, error recovery, notifications
      await root.dispatch('sbc-navigate', { path: '/browse' });
      assert.equal(app.router.getCurrent().path, '/browse');

      await root.dispatch('sbc-hero-action', { action: 'details', item: hero });
      await root.dispatch('sbc-hero-action', { action: 'watchlist', item: hero });
      await root.dispatch('sbc-hero-action', { action: 'play', item: hero });
      await root.dispatch('sbc-select-item', { id: heroId });
      await root.dispatch('sbc-details-action', { action: 'watchlist', item: hero });
      await root.dispatch('sbc-details-action', { action: 'play', item: hero });

      // Episode selection & play-next chaining
      const ep1 = { id: heroId, title: 'Ep 1', kind: 'EPISODE', durationSec: 1200 };
      const ep2 = { id: heroId, title: 'Ep 2', kind: 'EPISODE', durationSec: 1200 };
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
      await root.dispatch('sbc-endslate-action', { action: 'select-similar', id: heroId });

      await root.dispatch('sbc-search', { query: 'Star' });
      await root.dispatch('sbc-setting-change', { key: 'appLanguage', value: 'ar-SA' });
      await root.dispatch('sbc-privacy-action', { action: 'clear-watch-history' });
      await root.dispatch('sbc-error-recovery', { action: 'reauth' });
      assert.equal(app.router.getCurrent().path, '/auth');
      await root.dispatch('sbc-dismiss-notification', { id: 'n-1' });

      // Ecosystem events: Live TV, SyncPlay, Audio, Downloads, Cast, Admin, Profiles, Auth
      const timer = assertRecord(await app.scheduleRecording({ programId: 'p1', channelId: 'ch1', name: 'Live' }));
      await root.dispatch('sbc-livetv-action', { action: 'tune', channelId: heroId });
      await root.dispatch('sbc-livetv-action', { action: 'record', programId: 'p2', channelId: 'ch1', name: 'Late' });
      await root.dispatch('sbc-livetv-action', { action: 'cancel-timer', timerId: assertString(timer['id']) });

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

      await root.dispatch('sbc-download-action', { action: 'remove', itemId: heroId });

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
      await root.dispatch('sbc-metadata-action', { action: 'save', id: heroId, title: 'Updated' });
      await root.dispatch('sbc-metadata-action', { action: 'identify', id: heroId, title: 'Match' });
      await root.dispatch('sbc-metadata-action', { action: 'create-collection', id: heroId, collectionName: 'Sci-Fi' });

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

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { createMediaApp } from '#app/createMediaApp';
import { assertRecord, createTargetConfigFixture, isRecord } from '#test-fixtures';
import { mountMediaViews } from '../mountMediaViews.ts';
import { selectStoreState } from '#selectors';

function isHtmlElement(v: unknown): v is HTMLElement {
  return isRecord(v) && typeof v['tagName'] === 'string';
}

function createMockMountHost() {
  const docAttrs = new Map<string, string>();
  const documentElement = {
    dir: 'ltr',
    lang: 'en-US',
    dataset: {} as Record<string, string>,
    attrs: docAttrs,
    getAttribute(k: string) { return docAttrs.get(k) ?? null; },
    setAttribute(k: string, v: string) { docAttrs.set(k, String(v)); },
    style: { setProperty() {} },
  };

  const listenersMap = () => new Map<string, Set<EventListenerOrEventListenerObject>>();
  const makeEl = (tag: string, slots?: Record<string, unknown>) => {
    const listeners = listenersMap();
    const attrs = new Map<string, string>();
    const children: Array<Record<string, unknown>> = [];
    let _innerHTML = '';
    const el = {
      tagName: tag.toUpperCase(),
      ownerDocument: null as unknown,
      children,
      listeners,
      attrs,
      textContent: '',
      items: [] as unknown[],
      activePath: '',
      open: false,
      utilityState: undefined as unknown,
      get innerHTML() { return _innerHTML; },
      set innerHTML(val: string) { _innerHTML = String(val); children.length = 0; },
      appendChild(c: Record<string, unknown>) { children.push(c); return c; },
      contains: (n: unknown) => children.some((c) => c === n),
      setAttribute: (k: string, v: unknown) => { attrs.set(k, String(v)); },
      getAttribute: (k: string) => attrs.get(k) ?? null,
      hasAttribute: (k: string) => attrs.has(k),
      remove: () => {},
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
      querySelectorAll: () => [],
      querySelector: (sel: string) => slots?.[sel] ?? null,
    };
    return el;
  };

  const routeStatusEl = makeEl('div');
  const doc = {
    documentElement,
    createElement: (tag: string) => {
      const el = makeEl(tag);
      el['ownerDocument'] = doc;
      return el;
    },
    querySelector: (sel: string) => (sel === '#rs' ? routeStatusEl : null),
    getElementById: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const slots: Record<string, ReturnType<typeof makeEl>> = {
    '#bmsse-nav': makeEl('sbc-side-nav'),
    '#bmsse-notifs': makeEl('sbc-notification-center'),
    '#bmsse-view': makeEl('section'),
    '#bmsse-audio-bar': makeEl('sbc-audio-mini-player'),
    '#diagnostics': makeEl('pre'),
    '#bmsse-layout-inspector': makeEl('sbc-layout-inspector'),
    '#bmsse-devtools': makeEl('sbc-devtools-overlay'),
  };
  for (const s of Object.values(slots)) s['ownerDocument'] = doc;

  const root = makeEl('div', slots);
  root['ownerDocument'] = doc;

  const winListeners = listenersMap();
  const windowRef = {
    listeners: winListeners,
    addEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (!fn) return;
      const set = winListeners.get(type) ?? new Set<EventListenerOrEventListenerObject>();
      set.add(fn);
      winListeners.set(type, set);
    },
    removeEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (fn) winListeners.get(type)?.delete(fn);
    },
    dispatchEvent() { return true; },
    dispatch(type: string, event: Record<string, unknown> = {}) {
      const synthetic = new Event(type);
      for (const [key, value] of Object.entries(event)) Reflect.set(synthetic, key, value);
      for (const fn of winListeners.get(type) ?? []) {
        if (typeof fn === 'function') fn(synthetic);
        else fn.handleEvent(synthetic);
      }
    },
  };

  return { doc, root, slots, windowRef };
}

describe('mountMediaViews', () => {
  it('should require a non-null root container element', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();
    assert.throws(() => mountMediaViews(app, null), /root DOM container/);
  });

  it('should mount shell chrome, sync RTL/diagnostics, handle remote keys, resolve pageshow, and clean up symmetrically', async () => {
    const runtime = { location: { protocol: 'https:', pathname: '/' } };
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      runtimeGlobal: runtime,
    });
    await app.boot();

    const { doc, root, slots, windowRef } = createMockMountHost();
    const rootUnknown: unknown = root;
    assert.ok(isHtmlElement(rootUnknown));
    const switched: string[] = [];

    Reflect.set(globalThis, 'document', doc);
    try {
      const unmount = mountMediaViews(app, rootUnknown, { onSwitchBackend: (m) => switched.push(m), windowRef });
      assert.ok(String(root.innerHTML).includes('bmsse-devtools'));
      assert.equal(String(root.innerHTML).includes('<select'), false);

      const nav = slots['#bmsse-nav'];
      assert.ok(nav && Array.isArray(nav.items) && nav.items.length > 0);
      assert.equal(nav.activePath, '/');
      assert.equal(doc.querySelector('#rs')?.textContent, '/');
      const diagJson = assertRecord(JSON.parse(String(slots['#diagnostics']?.textContent ?? '')));
      assert.equal(diagJson['backendId'], app.backend.id);

      await root.dispatch('sbc-devtools-source-change', { flavor: 'ott' });
      assert.deepEqual(switched, ['ott']);

      app.router.navigate('/browse');
      assert.equal(nav.activePath, '/browse');
      windowRef.dispatch('keydown', { key: 'ArrowDown', keyCode: 40 });
      windowRef.dispatch('keydown', { key: 'Escape', keyCode: 27 });
      assert.equal(app.router.getCurrent().path, '/');

      app.setLocale('ar-SA');
      assert.equal(doc.documentElement.dir, 'rtl');
      assert.equal(doc.documentElement.lang, 'ar-SA');

      runtime.location.pathname = '/live-tv';
      windowRef.dispatch('pageshow');
      assert.equal(nav.activePath, '/live-tv');
      const pageshowDiag = assertRecord(JSON.parse(String(slots['#diagnostics']?.textContent ?? '')));
      assert.equal(pageshowDiag['route'], '/live-tv');

      unmount();
      assert.equal(windowRef.listeners.get('keydown')?.size ?? 0, 0);
      assert.equal(windowRef.listeners.get('pageshow')?.size ?? 0, 0);
      runtime.location.pathname = '/browse';
      app.router.resolveCurrent();
      assert.equal(nav.activePath, '/live-tv');
    } finally {
      Reflect.deleteProperty(globalThis, 'document');
      Reflect.deleteProperty(globalThis, '__OPENCLIENT_AUTOMATION__');
    }
  });


  it('auto-dismisses toasts after the configured timeout and clears timers on unmount', async () => {
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      notificationAutoDismissMs: 12,
    });
    await app.boot();
    const { doc, root, windowRef } = createMockMountHost();
    const rootUnknown: unknown = root;
    assert.ok(isHtmlElement(rootUnknown));
    Reflect.set(globalThis, 'document', doc);
    try {
      const unmount = mountMediaViews(app, rootUnknown, { windowRef });
      app.store.dispatch('NOTIFICATION/PUSH', { message: 'Auto dismiss test' });
      assert.equal(selectStoreState(app.store).notifications.length, 1);
      await new Promise((resolve) => setTimeout(resolve, 30));
      assert.equal(selectStoreState(app.store).notifications.length, 0);
      unmount();
    } finally {
      Reflect.deleteProperty(globalThis, 'document');
    }
  });

  it('[SPEC-VIS-004] should handle sbc-nav-utility theme/inspector/devtools toggles and preserve zero-FOUC init in index.html', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();

    const { doc, root, slots, windowRef } = createMockMountHost();
    const rootUnknown: unknown = root;
    assert.ok(isHtmlElement(rootUnknown));
    const stored = new Map<string, string>();
    const prevStorage = Reflect.get(globalThis, 'localStorage');

    Reflect.set(globalThis, 'document', doc);
    Reflect.set(globalThis, 'localStorage', {
      getItem: (k: string) => stored.get(k) ?? null,
      setItem: (k: string, v: string) => { stored.set(k, String(v)); },
    });

    try {
      const unmount = mountMediaViews(app, rootUnknown, { windowRef });
      const nav = slots['#bmsse-nav'];
      const inspector = slots['#bmsse-layout-inspector'];
      assert.ok(nav && inspector);
      assert.match(String(root.innerHTML), /id="bmsse-layout-inspector"[^>]*hide-trigger/);
      assert.equal(doc.documentElement.getAttribute('data-theme'), 'dark');
      assert.equal(isRecord(nav.utilityState) ? nav.utilityState['themeMode'] : undefined, 'dark');

      await root.dispatch('sbc-nav-utility', { action: 'toggle-theme' });
      assert.equal(doc.documentElement.getAttribute('data-theme'), 'light');
      assert.equal(stored.get('openclient-theme'), 'light');

      await root.dispatch('sbc-nav-utility', { action: 'toggle-theme' });
      assert.equal(doc.documentElement.getAttribute('data-theme'), 'dark');

      await root.dispatch('sbc-nav-utility', { action: 'toggle-inspector' });
      assert.equal(inspector.open, true);
      await root.dispatch('sbc-nav-utility', { action: 'toggle-devtools' });
      assert.equal(inspector.open, false);

      unmount();
      const indexHtml = await fs.readFile(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../public/index.html'), 'utf8');
      const initScriptIdx = indexHtml.indexOf("localStorage.getItem('openclient-theme')");
      const styleIdx = indexHtml.indexOf('<style>');
      assert.ok(initScriptIdx > 0 && styleIdx > initScriptIdx);
      assert.match(indexHtml, /:root\[data-theme="light"\]/);
      assert.match(indexHtml, /:root\[data-theme="light"\] sbc-video-player/);
    } finally {
      Reflect.deleteProperty(globalThis, 'document');
      Reflect.deleteProperty(globalThis, '__OPENCLIENT_AUTOMATION__');
      if (prevStorage === undefined) Reflect.deleteProperty(globalThis, 'localStorage');
      else Reflect.set(globalThis, 'localStorage', prevStorage);
    }
  });
});

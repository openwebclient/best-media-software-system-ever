import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DISPLAY_LAYOUT_MATRIX,
  bindContainerDisplayMatrix,
  resolveDisplayLayout,
  scaleToContainerWidth,
  type DisplayLayoutMode,
  type ResolvedDisplayLayout,
} from '../displayMatrix.ts';

function createMockDom(initialWidth = 1280, initialHeight = 800) {
  let width = initialWidth;
  let height = initialHeight;
  const makeNode = () => {
    const attrs = new Map<string, string>();
    const vars = new Map<string, string>();
    return {
      attrs, vars,
      setAttribute(k: string, v: string) { attrs.set(k, v); },
      getAttribute(k: string) { return attrs.get(k) ?? null; },
      style: { setProperty(k: string, v: string) { vars.set(k, v); } },
    };
  };
  const docEl = makeNode();
  const el = {
    ...makeNode(),
    get clientWidth() { return width; },
    get clientHeight() { return height; },
    getBoundingClientRect: () => ({ width, height }),
    ownerDocument: { documentElement: docEl },
  };
  const winListeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  const windowRef = {
    get innerWidth() { return width; },
    get innerHeight() { return height; },
    addEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (!fn) return;
      const s = winListeners.get(type) ?? new Set();
      s.add(fn); winListeners.set(type, s);
    },
    removeEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (fn) winListeners.get(type)?.delete(fn);
    },
    triggerResize(nextW: number, nextH: number) {
      width = nextW; height = nextH;
      for (const fn of winListeners.get('resize') ?? []) {
        if (typeof fn === 'function') fn(new Event('resize'));
        else fn.handleEvent(new Event('resize'));
      }
    },
    listenerCount: () => [...winListeners.values()].reduce((acc, s) => acc + s.size, 0),
  };

  return { el: el as never, elNode: el, docEl, windowRef, setSize(w: number, h: number) { width = w; height = h; } };
}

describe('[SPEC-LAY-001] Deterministic Container-Aware Display Matrix', () => {
  it('should resolve all 6 matrix rows across TV, console, dpad, mobile, tablet, desktop, and short-height clamp', () => {
    assert.equal(Object.keys(DISPLAY_LAYOUT_MATRIX).length, 6);

    const tvWide = resolveDisplayLayout({ clientClass: 'smart-tv' }, { width: 1920, height: 1080 });
    assert.equal(tvWide.mode, 'tv-10ft');
    assert.equal(tvWide.navChrome, 'collapsed-rail');
    assert.equal(tvWide.sideNavLayout, 'rail');
    assert.equal(tvWide.gridColumns, 4);
    assert.equal(tvWide.density, 'spacious');
    assert.equal(tvWide.minHitTargetPx, 48);
    assert.equal(tvWide.heroDensity, 'standard');

    assert.equal(resolveDisplayLayout({ clientClass: 'console' }, { width: 960, height: 540 }).mode, 'tv-compact');
    assert.equal(resolveDisplayLayout({ formFactor: 'tv' }, { width: 1280, height: 720 }).mode, 'tv-10ft');
    assert.equal(resolveDisplayLayout({ inputMode: 'dpad' }, { width: 1000, height: 480 }).heroDensity, 'compact');
    assert.equal(resolveDisplayLayout({ clientClass: 'browser' }, { width: 390, height: 844 }).mode, 'mobile-compact');
    assert.equal(resolveDisplayLayout({ clientClass: 'browser' }, { width: 768, height: 1024 }).mode, 'tablet-split');
    assert.equal(resolveDisplayLayout({ clientClass: 'browser' }, { width: 1280, height: 800 }).mode, 'desktop-standard');
    assert.equal(resolveDisplayLayout({ clientClass: 'browser' }, { width: 1440, height: 900 }).mode, 'desktop-wide');
  });

  it('should track bidirectional live container resizes (1280 -> 390 -> 768 -> 1440 -> 1280) and stamp DOM attributes', () => {
    const dom = createMockDom(1280, 800);
    const seen: DisplayLayoutMode[] = [];
    let roCallback: ((entries: Array<{ contentRect: { width: number; height: number } }>) => void) | null = null;
    let activeObservers = 0;

    const prevRO = globalThis.ResizeObserver;
    class MockResizeObserver {
      constructor(cb: (entries: Array<{ contentRect: { width: number; height: number } }>) => void) { roCallback = cb; }
      observe() { activeObservers += 1; }
      disconnect() { activeObservers -= 1; }
    }
    Reflect.set(globalThis, 'ResizeObserver', MockResizeObserver);

    try {
      const ctrl = bindContainerDisplayMatrix(dom.el, { clientClass: 'browser' }, (l) => seen.push(l.mode), { windowRef: dom.windowRef, search: '' });
      assert.equal(dom.elNode.getAttribute('data-layout-mode'), 'desktop-standard');
      assert.equal(dom.docEl.getAttribute('data-layout-strict'), 'true');
      assert.equal(dom.docEl.getAttribute('data-layout-override'), 'false');
      assert.equal(dom.docEl.vars.get('--sbc-grid-cols'), '3');

      const resizeViaRo = (w: number, h: number) => { dom.setSize(w, h); roCallback?.([{ contentRect: { width: w, height: h } }]); };
      resizeViaRo(390, 844);
      assert.equal(ctrl.getCurrent().navChrome, 'bottom-bar');
      assert.equal(ctrl.getCurrent().sideNavLayout, 'bottom-bar');
      resizeViaRo(768, 1024);
      assert.equal(ctrl.getCurrent().navChrome, 'top-bar-drawer');
      resizeViaRo(1440, 900);
      assert.equal(ctrl.getCurrent().gridColumns, 4);
      resizeViaRo(1280, 480);
      assert.equal(ctrl.getCurrent().heroDensity, 'compact');
      resizeViaRo(1280, 800);
      assert.equal(ctrl.getCurrent().heroDensity, 'standard');

      assert.deepEqual(seen, ['desktop-standard', 'mobile-compact', 'tablet-split', 'desktop-wide', 'desktop-standard', 'desktop-standard']);
      ctrl.cleanup();
      assert.equal(activeObservers, 0);
      assert.equal(dom.windowRef.listenerCount(), 0);
    } finally {
      Reflect.set(globalThis, 'ResizeObserver', prevRO);
    }
  });

  it('should honor strictBinding toggle, explicit overrideMode > ?layout precedence, and continuous 0..1 dogfooding scale', () => {
    assert.equal(scaleToContainerWidth(0), 320);
    assert.equal(scaleToContainerWidth(0.5), 1120);
    assert.equal(scaleToContainerWidth(1), 1920);
    assert.equal(scaleToContainerWidth(-5), 320);
    assert.equal(scaleToContainerWidth(99), 1920);

    const directOverride = resolveDisplayLayout({ clientClass: 'browser' }, { width: 1440, height: 900 }, 'mobile-compact');
    assert.equal(directOverride.mode, 'mobile-compact');
    assert.equal(directOverride.isOverridden, true);
    assert.equal(directOverride.overrideSource, 'api');

    const locked = resolveDisplayLayout({ clientClass: 'browser' }, { width: 1440, height: 900 }, { strictBinding: true, overrideMode: 'mobile-compact' });
    assert.equal(locked.mode, 'desktop-wide');
    assert.equal(locked.isOverridden, false);

    const dom = createMockDom(1280, 800);
    const changes: ResolvedDisplayLayout[] = [];
    const ctrl = bindContainerDisplayMatrix(dom.el, { clientClass: 'browser' }, (l) => changes.push(l), {
      windowRef: dom.windowRef,
      search: '?layout=mobile-compact',
    });

    assert.equal(ctrl.getCurrent().mode, 'mobile-compact');
    assert.equal(ctrl.getCurrent().strictBinding, false);
    assert.equal(ctrl.getCurrent().isOverridden, true);
    assert.equal(ctrl.getCurrent().overrideSource, 'query');
    assert.equal(dom.elNode.getAttribute('data-layout-strict'), 'false');
    assert.equal(dom.elNode.getAttribute('data-layout-override'), 'true');

    ctrl.setStrictBinding(true);
    assert.equal(ctrl.getCurrent().mode, 'desktop-standard');
    assert.equal(ctrl.getCurrent().isOverridden, false);
    assert.equal(dom.elNode.getAttribute('data-layout-strict'), 'true');

    const sweepModes = [0, 0.25, 0.5, 0.85, 1].map((s) => ctrl.setOverrideScale(s).mode);
    assert.deepEqual(sweepModes, ['mobile-compact', 'tablet-split', 'desktop-standard', 'desktop-wide', 'desktop-wide']);
    assert.equal(ctrl.getCurrent().overrideSource, 'api');

    ctrl.setOverrideScale(null);
    ctrl.setStrictBinding(true);
    dom.windowRef.triggerResize(390, 844);
    assert.equal(ctrl.getCurrent().mode, 'mobile-compact');
    assert.equal(ctrl.getCurrent().isOverridden, false);
    ctrl.cleanup();

    const apiBeatsQuery = bindContainerDisplayMatrix(dom.el, { clientClass: 'browser' }, () => {}, {
      windowRef: dom.windowRef, search: '?layout=mobile-compact', overrideMode: 'tv-10ft',
    });
    assert.equal(apiBeatsQuery.getCurrent().mode, 'tv-10ft');
    assert.equal(apiBeatsQuery.getCurrent().overrideSource, 'api');
    apiBeatsQuery.cleanup();

    const autoQuery = bindContainerDisplayMatrix(dom.el, { clientClass: 'browser' }, () => {}, {
      windowRef: dom.windowRef, search: '?layout=auto&layoutScale=0',
    });
    assert.equal(autoQuery.getCurrent().strictBinding, true);
    assert.equal(autoQuery.getCurrent().isOverridden, false);
    autoQuery.cleanup();
  });

  it('should leak zero listeners across 50 bind+resize+cleanup cycles', () => {
    const dom = createMockDom(1280, 800);
    for (let i = 0; i < 50; i += 1) {
      const ctrl = bindContainerDisplayMatrix(dom.el, { clientClass: 'browser' }, () => {}, { windowRef: dom.windowRef, search: '' });
      dom.windowRef.triggerResize(i % 2 === 0 ? 390 : 1440, 844);
      ctrl.cleanup();
    }
    assert.equal(dom.windowRef.listenerCount(), 0);
  });

  it('[SPEC-LAY-002] should support TV 720p D-Pad device simulation, WxH rotation, strictBinding snapback, and 0..1 scale sweep', () => {
    const dom = createMockDom(1280, 800);
    const ctrl = bindContainerDisplayMatrix(dom.el, { clientClass: 'browser' }, () => {}, { windowRef: dom.windowRef, search: '' });

    assert.equal(ctrl.getCurrent().mode, 'desktop-standard');
    assert.equal(ctrl.getCurrent().strictBinding, true);

    const tv720 = ctrl.setSimulation({ device: { clientClass: 'smart-tv', inputMode: 'dpad' }, width: 1280, height: 720 });
    assert.equal(tv720.mode, 'tv-10ft');
    assert.equal(tv720.navChrome, 'collapsed-rail');
    assert.equal(tv720.strictBinding, false);
    assert.equal(tv720.isOverridden, true);
    assert.equal(dom.elNode.getAttribute('data-layout-mode'), 'tv-10ft');

    const rotated = ctrl.setSimulation({ device: { clientClass: 'smart-tv', inputMode: 'dpad' }, width: 720, height: 1280 });
    assert.equal(rotated.mode, 'tv-compact');
    assert.equal(rotated.width, 720);
    assert.equal(rotated.height, 1280);

    const sweep = ctrl.runScaleSweep();
    assert.equal(sweep.length, 5);
    assert.deepEqual(sweep.map((r) => r.mode), ['mobile-compact', 'tablet-split', 'desktop-standard', 'desktop-wide', 'desktop-wide']);
    assert.equal(ctrl.getCurrent().mode, 'tv-compact');

    const snapped = ctrl.setStrictBinding(true);
    assert.equal(snapped.strictBinding, true);
    assert.equal(snapped.isOverridden, false);
    assert.equal(snapped.mode, 'desktop-standard');
    ctrl.cleanup();
  });
});

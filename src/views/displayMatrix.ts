import {
  DISPLAY_LAYOUT_MATRIX as SBC_MATRIX,
  bindContainerDisplayMatrix as sbcBindDisplayMatrix,
  resolveDisplayLayout as sbcResolveDisplayLayout,
  scaleToContainerWidth as sbcScaleToWidth,
  type ResolvedDisplayLayout as SbcResolvedLayout,
} from 'shared-browser-client-components';
import type {
  ContainerDimensions, DisplayDeviceInput, DisplayLayoutMode, DisplayMatrixController, DisplayMatrixOptions,
  DisplayMatrixRow, DisplayOverrideSource, DisplayResolveOptions, ResolvedDisplayLayout,
} from "./types/index.ts";

export type {
  ContainerDimensions, DisplayDensity, DisplayDeviceInput, DisplayHeroDensity, DisplayLayoutMode, DisplayMatrixController,
  DisplayMatrixOptions, DisplayMatrixRow, DisplayNavChrome, DisplayOverrideSource, DisplayResolveOptions, ResolvedDisplayLayout,
} from "./types/index.ts";

const toRow = (mode: DisplayLayoutMode): DisplayMatrixRow => {
  const r = SBC_MATRIX[mode];
  const sideNavLayout = r.navChrome === 'collapsed-rail' ? 'rail' : r.navChrome === 'top-bar-drawer' ? 'drawer' : r.navChrome;
  return { mode, navChrome: r.navChrome, sideNavLayout, gridColumns: r.gridColumns, density: r.density, minHitTargetPx: r.minHitTargetPx };
};

/** Canonical `DeviceContext x ContainerDimensions` display matrix governing layout, chrome, and density. */
export const DISPLAY_LAYOUT_MATRIX: Readonly<Record<DisplayLayoutMode, DisplayMatrixRow>> = Object.freeze({
  'tv-10ft': toRow('tv-10ft'),
  'tv-compact': toRow('tv-compact'),
  'mobile-compact': toRow('mobile-compact'),
  'tablet-split': toRow('tablet-split'),
  'desktop-standard': toRow('desktop-standard'),
  'desktop-wide': toRow('desktop-wide'),
});

const normDev = (d: DisplayDeviceInput): DisplayDeviceInput => (d.formFactor === 'tv' ? { ...d, clientClass: 'smart-tv' } : d);
const adaptLayout = (res: SbcResolvedLayout, overrideSource?: DisplayOverrideSource, hasDevOv = false, overrideScale: number | null = null): ResolvedDisplayLayout => {
  const mode: DisplayLayoutMode = res.mode === 'mobile-landscape' ? 'mobile-compact' : res.mode;
  const isOverridden = res.isOverridden || (!res.strictBinding && hasDevOv);
  const src: DisplayOverrideSource = !isOverridden ? 'none' : (overrideSource ?? (res.overrideSource === 'query' ? 'query' : 'api'));

  return {
    ...DISPLAY_LAYOUT_MATRIX[mode],
    heroDensity: res.containerHeight > 0 && res.containerHeight < 520 ? 'compact' : 'standard',
    width: res.containerWidth,
    height: res.containerHeight,
    strictBinding: res.strictBinding,
    isOverridden,
    overrideSource: src,
    overrideScale: isOverridden ? overrideScale : null,
  };
};

/** Maps a continuous `0..1` dogfooding scale onto a container width (`min..max`). */
export const scaleToContainerWidth = (s: number, min = 320, max = 1920): number =>
  sbcScaleToWidth(s, { minWidth: min, maxWidth: max });

/** Deterministically resolves a layout from `(deviceContext, dimensions)` with strict-binding & override precedence. */
export function resolveDisplayLayout(
  dc: DisplayDeviceInput,
  dim: ContainerDimensions,
  ov?: DisplayLayoutMode | DisplayResolveOptions | null,
): ResolvedDisplayLayout {
  const o: DisplayResolveOptions = typeof ov === 'string' ? { strictBinding: false, overrideMode: ov, overrideSource: 'api' } : (ov ?? {});
  const strict = o.strictBinding ?? true, oMode = strict ? null : (o.overrideMode ?? null);
  const res = sbcResolveDisplayLayout(normDev(!strict && o.overrideDevice ? o.overrideDevice : dc), dim, {
    strictBinding: strict, overrideMode: oMode,
    overrideScale: !oMode && !strict ? (o.overrideScale ?? null) : null,
    overrideDimensions: strict ? null : (o.overrideDimensions ?? null),
  });
  const sc = !oMode && !strict && typeof o.overrideScale === 'number' && Number.isFinite(o.overrideScale) ? res.scale01 : null;
  return adaptLayout(res, o.overrideSource, Boolean(o.overrideDevice), sc);
}

/** Binds `ResizeObserver` (with `window.resize` fallback) to stamp Display Matrix attributes & sync nav chrome. */
export function bindContainerDisplayMatrix(
  el: HTMLElement,
  dc: DisplayDeviceInput,
  onChange: (l: ResolvedDisplayLayout) => void,
  opts: DisplayMatrixOptions = {},
): DisplayMatrixController {
  const win = opts.windowRef !== undefined ? opts.windowRef : (typeof window !== 'undefined' ? window : null);
  let simDev: DisplayDeviceInput | null = null;
  let lastScale: number | null = opts.overrideScale ?? null;
  let lastKey = '';

  const stampDoc = (c: ResolvedDisplayLayout): void => {
    const docEl = el.ownerDocument?.documentElement;
    const pairs = [
      ['layout-mode', c.mode], ['nav-chrome', c.navChrome], ['density', c.density],
      ['hero-density', c.heroDensity], ['layout-strict', c.strictBinding], ['layout-override', c.isOverridden],
    ] as const;
    for (const n of docEl ? [el, docEl] : [el]) {
      for (const [k, v] of pairs) n.setAttribute?.(`data-${k}`, String(v));
      n.style?.setProperty?.('--sbc-grid-cols', String(c.gridColumns));
    }
  };

  let cur: ResolvedDisplayLayout;
  const sync = (raw: SbcResolvedLayout, emit = true): ResolvedDisplayLayout => {
    cur = adaptLayout(raw, undefined, Boolean(simDev), lastScale);
    stampDoc(cur);
    const key = `${cur.mode}|${cur.heroDensity}|${cur.strictBinding}|${cur.isOverridden}`;
    if (emit && key !== lastKey) { lastKey = key; onChange(cur); }
    return cur;
  };

  const baseDev = normDev(dc);
  const inner = sbcBindDisplayMatrix(el, baseDev, {
    ...(opts.strictBinding !== undefined ? { strictBinding: opts.strictBinding } : {}),
    ...(opts.overrideMode !== undefined ? { overrideMode: opts.overrideMode } : {}),
    ...(opts.overrideScale !== undefined ? { overrideScale: opts.overrideScale } : {}),
    ...(opts.overrideDimensions !== undefined ? { overrideDimensions: opts.overrideDimensions } : {}),
    ...(opts.search !== undefined ? { querySearch: opts.search } : {}),
    onChange: (raw) => { sync(raw, true); },
  });

  cur = sync(inner.getLayout(), true);
  const onResize = (): void => { sync(inner.refresh(), true); };
  win?.addEventListener?.('resize', onResize);

  const applyInner = (raw: SbcResolvedLayout, scale: number | null = null): ResolvedDisplayLayout => {
    simDev = null; lastScale = scale; return sync(raw);
  };
  const resetOv = (dev: DisplayDeviceInput | null, dims: { width: number; height: number } | null): ResolvedDisplayLayout => {
    simDev = dev; inner.setDeviceContext(dev ?? baseDev); return sync(inner.setOverrideDimensions(dims));
  };

  return {
    rawController: inner,
    getCurrent: () => cur,
    refresh: () => sync(inner.refresh()),
    setStrictBinding: (b) => (b ? applyInner(inner.setStrictBinding(b)) : sync(inner.setStrictBinding(b))),
    setOverrideMode: (m) => applyInner(inner.setOverrideMode(m)),
    setOverrideScale: (s) => applyInner(inner.setOverrideScale(s), s),
    setSimulation: (sim) => {
      lastScale = null;
      return resetOv(sim?.device ? normDev(sim.device) : null, sim && (sim.width || sim.height) ? { width: sim.width ?? cur.width, height: sim.height ?? cur.height } : null);
    },
    runScaleSweep: (stops = [0, 0.25, 0.5, 0.75, 1]) => {
      const prev = cur, res = stops.map((s) => sync(inner.setOverrideScale(s), false));
      inner.setOverrideScale(null);
      if (prev.strictBinding) inner.setStrictBinding(true);
      else resetOv(simDev, { width: prev.width, height: prev.height });
      sync(inner.refresh(), false);
      return res;
    },
    cleanup: () => { inner.disconnect(); win?.removeEventListener?.('resize', onResize); },
  };
}

import {
  DISPLAY_LAYOUT_MATRIX as SBC_MATRIX,
  bindContainerDisplayMatrix as sbcBindDisplayMatrix,
  resolveDisplayLayout as sbcResolveDisplayLayout,
  scaleToContainerWidth as sbcScaleToWidth,
  type ContainerDisplayMatrixController,
  type DeviceContext,
  type ResolvedDisplayLayout as SbcResolvedLayout,
} from 'shared-browser-client-components';

/** Supported deterministic display layout modes, nav chrome, density, and override provenance unions. */
export type DisplayLayoutMode = 'tv-10ft' | 'tv-compact' | 'mobile-compact' | 'tablet-split' | 'desktop-standard' | 'desktop-wide';
export type DisplayNavChrome = 'collapsed-rail' | 'bottom-bar' | 'top-bar-drawer' | 'top-bar';
export type DisplayDensity = 'compact' | 'comfortable' | 'spacious';
export type DisplayHeroDensity = 'compact' | 'standard';
export type DisplayOverrideSource = 'api' | 'query' | 'none';

/** Immutable row in `DISPLAY_LAYOUT_MATRIX`. */
export interface DisplayMatrixRow {
  readonly mode: DisplayLayoutMode;
  readonly navChrome: DisplayNavChrome;
  readonly sideNavLayout: 'rail' | 'drawer' | 'top-bar' | 'bottom-bar';
  readonly gridColumns: number;
  readonly density: DisplayDensity;
  readonly minHitTargetPx: number;
}

/** Observed container CSS dimensions and minimal device capability input. */
export interface ContainerDimensions { readonly width: number; readonly height: number; }
export type DisplayDeviceInput = Partial<Pick<DeviceContext, 'clientClass' | 'inputModalities'>> & {
  readonly formFactor?: string;
  readonly inputMode?: string;
};

/** Toggleable strict-binding flag and explicit mode, device/dimension simulation, or 0..1 scale override inputs. */
export interface DisplayResolveOptions {
  readonly strictBinding?: boolean;
  readonly overrideMode?: DisplayLayoutMode | null;
  readonly overrideScale?: number | null;
  readonly overrideDevice?: DisplayDeviceInput | null;
  readonly overrideDimensions?: ContainerDimensions | null;
  readonly overrideSource?: DisplayOverrideSource;
}

/** Resolved display layout contract stamped onto DOM attributes and emitted on resize. */
export interface ResolvedDisplayLayout extends DisplayMatrixRow {
  readonly heroDensity: DisplayHeroDensity;
  readonly width: number;
  readonly height: number;
  readonly strictBinding: boolean;
  readonly isOverridden: boolean;
  readonly overrideSource: DisplayOverrideSource;
  readonly overrideScale: number | null;
}

/** Binding options for `bindContainerDisplayMatrix` including URL query override and window injection. */
export interface DisplayMatrixOptions extends DisplayResolveOptions {
  readonly search?: string;
  readonly windowRef?: (Pick<Window, 'addEventListener' | 'removeEventListener'> & {
    readonly innerWidth?: number;
    readonly innerHeight?: number;
  }) | null;
}

/** Live controller for toggling strict binding, explicit mode/device/0..1 overrides, sweeps, and zero-leak cleanup. */
export interface DisplayMatrixController {
  readonly rawController: ContainerDisplayMatrixController;
  getCurrent(): ResolvedDisplayLayout;
  setStrictBinding(enabled: boolean): ResolvedDisplayLayout;
  setOverrideMode(mode: DisplayLayoutMode | null): ResolvedDisplayLayout;
  setOverrideScale(scale01: number | null): ResolvedDisplayLayout;
  setSimulation(sim: { readonly device?: DisplayDeviceInput | null; readonly width?: number; readonly height?: number } | null): ResolvedDisplayLayout;
  runScaleSweep(stops?: readonly number[]): ResolvedDisplayLayout[];
  refresh(): ResolvedDisplayLayout;
  cleanup(): void;
}

const toRow = (mode: DisplayLayoutMode): DisplayMatrixRow => {
  const r = SBC_MATRIX[mode];
  const sideNavLayout = r.navChrome === 'collapsed-rail' ? 'rail' : r.navChrome === 'bottom-bar' ? 'bottom-bar' : r.navChrome === 'top-bar' ? 'top-bar' : 'drawer';
  return { mode, navChrome: r.navChrome, sideNavLayout, gridColumns: r.gridColumns, density: r.density, minHitTargetPx: r.minHitTargetPx };
};

const MODES: readonly DisplayLayoutMode[] = ['tv-10ft', 'tv-compact', 'mobile-compact', 'tablet-split', 'desktop-standard', 'desktop-wide'];

/** Canonical `DeviceContext x ContainerDimensions` display matrix governing layout, chrome, and density. */
export const DISPLAY_LAYOUT_MATRIX: Readonly<Record<DisplayLayoutMode, DisplayMatrixRow>> = Object.freeze(
  Object.fromEntries(MODES.map((m) => [m, toRow(m)])) as Record<DisplayLayoutMode, DisplayMatrixRow>,
);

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
  const strict = o.strictBinding ?? true;
  const res = sbcResolveDisplayLayout(normDev(!strict && o.overrideDevice ? o.overrideDevice : dc), dim, {
    strictBinding: strict,
    overrideMode: !strict ? o.overrideMode : null,
    overrideScale: !strict && !o.overrideMode ? o.overrideScale : null,
    overrideDimensions: !strict ? o.overrideDimensions : null,
  });
  const sc = !strict && !o.overrideMode && typeof o.overrideScale === 'number' && Number.isFinite(o.overrideScale) ? res.scale01 : null;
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
    strictBinding: opts.strictBinding,
    overrideMode: opts.overrideMode,
    overrideScale: opts.overrideScale,
    overrideDimensions: opts.overrideDimensions,
    querySearch: opts.search,
    onChange: (raw) => { sync(raw, true); },
  });

  cur = sync(inner.getLayout(), true);
  const onResize = (): void => { sync(inner.refresh(), true); };
  win?.addEventListener?.('resize', onResize);

  return {
    rawController: inner,
    getCurrent: () => cur,
    refresh: () => sync(inner.refresh()),
    setStrictBinding: (b) => { if (b) { simDev = null; lastScale = null; } return sync(inner.setStrictBinding(b)); },
    setOverrideMode: (m) => { simDev = null; lastScale = null; return sync(inner.setOverrideMode(m)); },
    setOverrideScale: (s) => { simDev = null; lastScale = s; return sync(inner.setOverrideScale(s)); },
    setSimulation: (sim) => {
      simDev = sim?.device ? normDev(sim.device) : null;
      lastScale = null;
      inner.setDeviceContext(simDev ?? baseDev);
      return sync(inner.setOverrideDimensions(sim && (sim.width || sim.height) ? { width: sim.width ?? cur.width, height: sim.height ?? cur.height } : null));
    },
    runScaleSweep: (stops = [0, 0.25, 0.5, 0.75, 1]) => {
      const prev = cur;
      const res = stops.map((s) => sync(inner.setOverrideScale(s), false));
      inner.setOverrideScale(null);
      if (prev.strictBinding) inner.setStrictBinding(true);
      else { inner.setDeviceContext(simDev ?? baseDev); inner.setOverrideDimensions({ width: prev.width, height: prev.height }); }
      sync(inner.refresh(), false);
      return res;
    },
    cleanup: () => { inner.disconnect(); win?.removeEventListener?.('resize', onResize); },
  };
}

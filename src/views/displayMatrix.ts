import type { DeviceContext } from 'shared-browser-client-components';

/** Supported deterministic display layout modes, nav chrome, density, and override provenance unions. */
export type DisplayLayoutMode = 'tv-10ft' | 'tv-compact' | 'mobile-compact' | 'tablet-split' | 'desktop-standard' | 'desktop-wide';
export type DisplayNavChrome = 'collapsed-rail' | 'bottom-bar' | 'top-bar-drawer' | 'top-bar';
export type DisplayDensity = 'compact' | 'comfortable' | 'spacious';
export type DisplayHeroDensity = 'compact' | 'standard';
export type DisplayOverrideSource = 'api' | 'query' | 'none';

/** Immutable row in `DISPLAY_LAYOUT_MATRIX`. */
export interface DisplayMatrixRow {
  readonly mode: DisplayLayoutMode; readonly navChrome: DisplayNavChrome; readonly sideNavLayout: 'rail' | 'drawer' | 'top-bar';
  readonly gridColumns: number; readonly density: DisplayDensity; readonly minHitTargetPx: number;
}
/** Observed container CSS dimensions and minimal device capability input. */
export interface ContainerDimensions { readonly width: number; readonly height: number; }
export type DisplayDeviceInput = Partial<Pick<DeviceContext, 'clientClass' | 'inputModalities'>> & { readonly formFactor?: string; readonly inputMode?: string };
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
  readonly heroDensity: DisplayHeroDensity; readonly width: number; readonly height: number;
  readonly strictBinding: boolean; readonly isOverridden: boolean;
  readonly overrideSource: DisplayOverrideSource; readonly overrideScale: number | null;
}
/** Binding options for `bindContainerDisplayMatrix` including URL query override and window injection. */
export interface DisplayMatrixOptions extends DisplayResolveOptions {
  readonly search?: string;
  readonly windowRef?: (Pick<Window, 'addEventListener' | 'removeEventListener'> & { readonly innerWidth?: number; readonly innerHeight?: number }) | null;
}
/** Live controller for toggling strict binding, explicit mode/device/0..1 overrides, sweeps, and zero-leak cleanup. */
export interface DisplayMatrixController {
  getCurrent(): ResolvedDisplayLayout;
  setStrictBinding(enabled: boolean): ResolvedDisplayLayout;
  setOverrideMode(mode: DisplayLayoutMode | null): ResolvedDisplayLayout;
  setOverrideScale(scale01: number | null): ResolvedDisplayLayout;
  setSimulation(sim: { readonly device?: DisplayDeviceInput | null; readonly width?: number; readonly height?: number } | null): ResolvedDisplayLayout;
  runScaleSweep(stops?: readonly number[]): ResolvedDisplayLayout[];
  refresh(): ResolvedDisplayLayout;
  cleanup(): void;
}

const mk = (mode: DisplayLayoutMode, navChrome: DisplayNavChrome, sideNavLayout: 'rail' | 'drawer' | 'top-bar', gridColumns: number, density: DisplayDensity, minHitTargetPx: number): DisplayMatrixRow =>
  ({ mode, navChrome, sideNavLayout, gridColumns, density, minHitTargetPx });

/** Canonical `DeviceContext x ContainerDimensions` display matrix governing layout, chrome, and density. */
export const DISPLAY_LAYOUT_MATRIX: Readonly<Record<DisplayLayoutMode, DisplayMatrixRow>> = Object.freeze({
  'tv-10ft': mk('tv-10ft', 'collapsed-rail', 'rail', 4, 'spacious', 48), 'tv-compact': mk('tv-compact', 'collapsed-rail', 'rail', 3, 'comfortable', 48),
  'mobile-compact': mk('mobile-compact', 'bottom-bar', 'drawer', 1, 'compact', 44), 'tablet-split': mk('tablet-split', 'top-bar-drawer', 'drawer', 2, 'comfortable', 44),
  'desktop-standard': mk('desktop-standard', 'top-bar', 'top-bar', 3, 'comfortable', 40), 'desktop-wide': mk('desktop-wide', 'top-bar', 'top-bar', 4, 'spacious', 40),
});

const c01 = (v: number): number => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
const isM = (v: string | null | undefined): v is DisplayLayoutMode => Boolean(v && v in DISPLAY_LAYOUT_MATRIX);
const pick = (d: DisplayDeviceInput, w: number): DisplayLayoutMode =>
  (d.clientClass === 'smart-tv' || d.clientClass === 'console' || (d.clientClass as string) === 'tv' || d.formFactor === 'tv' || d.inputMode === 'dpad')
    ? (w >= 1280 ? 'tv-10ft' : 'tv-compact')
    : w < 640 ? 'mobile-compact' : w < 1024 ? 'tablet-split' : w < 1440 ? 'desktop-standard' : 'desktop-wide';

/** Maps a continuous `0..1` dogfooding scale onto a container width (`min..max`). */
export const scaleToContainerWidth = (s: number, min = 320, max = 1920): number => Math.round(min + c01(s) * (max - min));

/** Deterministically resolves a layout from `(deviceContext, dimensions)` with strict-binding & override precedence. */
export function resolveDisplayLayout(dc: DisplayDeviceInput, dim: ContainerDimensions, ov?: DisplayLayoutMode | DisplayResolveOptions | null): ResolvedDisplayLayout {
  const o: DisplayResolveOptions = typeof ov === 'string' ? { strictBinding: false, overrideMode: ov, overrideSource: 'api' } : (ov ?? {});
  const strictBinding = o.strictBinding ?? true, uM = !strictBinding && isM(o.overrideMode);
  const overrideScale = !strictBinding && !uM && typeof o.overrideScale === 'number' && Number.isFinite(o.overrideScale) ? c01(o.overrideScale) : null;

  const d = !strictBinding && o.overrideDimensions ? o.overrideDimensions : dim;
  const width = overrideScale !== null ? scaleToContainerWidth(overrideScale) : Math.max(0, Math.round(d.width));
  const height = Math.max(0, Math.round(d.height));
  const isOverridden = uM || overrideScale !== null || Boolean(!strictBinding && (o.overrideDevice || o.overrideDimensions));

  return { ...DISPLAY_LAYOUT_MATRIX[uM ? o.overrideMode! : pick(!strictBinding && o.overrideDevice ? o.overrideDevice : dc, width)], heroDensity: height > 0 && height < 520 ? 'compact' : 'standard', width, height, strictBinding, isOverridden, overrideSource: isOverridden ? (o.overrideSource ?? 'api') : 'none', overrideScale };
}

/** Binds `ResizeObserver` (with `window.resize` fallback) to stamp Display Matrix attributes & sync nav chrome. */
export function bindContainerDisplayMatrix(el: HTMLElement, dc: DisplayDeviceInput, onChange: (l: ResolvedDisplayLayout) => void, opts: DisplayMatrixOptions = {}): DisplayMatrixController {
  const win = opts.windowRef !== undefined ? opts.windowRef : (typeof window !== 'undefined' ? window : null);
  const q = new URLSearchParams(opts.search ?? (typeof window !== 'undefined' ? window.location?.search ?? '' : ''));
  const st: { strictBinding: boolean; overrideMode: DisplayLayoutMode | null; overrideScale: number | null; overrideDevice: DisplayDeviceInput | null; overrideDimensions: ContainerDimensions | null; overrideSource: DisplayOverrideSource } = {
    strictBinding: true, overrideMode: null, overrideScale: null, overrideDevice: null, overrideDimensions: null, overrideSource: 'none',
  };

  const set = (m: DisplayLayoutMode | null, sc: number | null, src: DisplayOverrideSource, lock?: boolean): void => {
    st.overrideMode = m; st.overrideScale = sc === null ? null : c01(sc);
    if (m || st.overrideScale !== null) { st.overrideDevice = null; st.overrideDimensions = null; }
    st.overrideSource = m || st.overrideScale !== null ? src : 'none';
    st.strictBinding = lock ?? (st.overrideSource === 'none' ? st.strictBinding : false);
  };

  const ql = q.get('layout'), qs = q.get('layoutScale');
  if (ql !== 'auto') { if (isM(ql)) set(ql, null, 'query'); else if (qs && Number.isFinite(Number(qs))) set(null, Number(qs), 'query'); }
  if (opts.overrideMode !== undefined) set(opts.overrideMode, null, 'api', opts.strictBinding);
  if (opts.overrideScale !== undefined) set(null, opts.overrideScale, 'api', opts.strictBinding);
  if (opts.strictBinding !== undefined) st.strictBinding = opts.strictBinding;

  let cur: ResolvedDisplayLayout, last = '';
  const apply = (w?: number, h?: number): ResolvedDisplayLayout => {
    const b = el.getBoundingClientRect?.();
    cur = resolveDisplayLayout(dc, { width: w || b?.width || el.clientWidth || win?.innerWidth || 1280, height: h || b?.height || el.clientHeight || win?.innerHeight || 720 }, st);
    for (const n of [el, el.ownerDocument?.documentElement]) {
      if (!n) continue;
      for (const [k, v] of [['layout-mode', cur.mode], ['nav-chrome', cur.navChrome], ['density', cur.density], ['hero-density', cur.heroDensity], ['layout-strict', cur.strictBinding], ['layout-override', cur.isOverridden]] as const) n.setAttribute?.(`data-${k}`, String(v));
      n.style?.setProperty?.('--sbc-grid-cols', String(cur.gridColumns));
    }
    const k = `${cur.mode}|${cur.heroDensity}|${cur.width}x${cur.height}|${cur.strictBinding}|${cur.isOverridden}|${cur.overrideSource}|${cur.overrideScale}`;
    if (k !== last) { last = k; onChange(cur); }
    return cur;
  };

  cur = apply();
  const onR = (): void => { apply(); };
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver((e) => { apply(e[0]?.contentRect?.width, e[0]?.contentRect?.height); }) : null;
  ro?.observe(el); win?.addEventListener?.('resize', onR);

  return {
    getCurrent: () => cur, refresh: () => apply(),
    setStrictBinding: (b) => { st.strictBinding = Boolean(b); return apply(); },
    setOverrideMode: (m) => { set(m, null, 'api', m === null ? st.strictBinding : false); return apply(); },
    setOverrideScale: (s) => { set(null, s, 'api', s === null ? st.strictBinding : false); return apply(); },
    setSimulation: (sim) => {
      st.overrideMode = null; st.overrideScale = null;
      st.overrideDevice = sim?.device ?? null;
      st.overrideDimensions = sim && (sim.width || sim.height) ? { width: sim.width ?? cur.width, height: sim.height ?? cur.height } : null;

      st.overrideSource = sim ? 'api' : 'none';
      if (sim) st.strictBinding = false;
      return apply();
    },
    runScaleSweep: (stops = [0, 0.25, 0.5, 0.75, 1]) => {
      const prev = { ...st };
      const res = stops.map((s) => { set(null, s, 'api', false); return apply(); });
      Object.assign(st, prev); apply();
      return res;
    },
    cleanup: () => { ro?.disconnect(); win?.removeEventListener?.('resize', onR); },
  };
}

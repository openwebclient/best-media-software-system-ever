import * as sbc from 'shared-browser-client-components';
import type { RouteState } from '@build-once-spa/client-router';
import type { DevToolsLayoutControl, SbcSideNav } from 'shared-browser-client-components';
import { selectPlaybackState, selectSelectedItemFromStore } from '#selectors';
import type { ComposerApp, ComposerState } from '#types';
import type { DisplayLayoutMode, DisplayMatrixController, ResolvedDisplayLayout } from "./types/index.ts";

/** Selectable Display Matrix modes surfaced inside the DevTools drawer. */
export const COMPOSER_LAYOUT_MODES: ReadonlyArray<{ readonly id: DisplayLayoutMode | 'auto'; readonly label: string }> = Object.freeze([
  { id: 'auto', label: 'Auto (Matrix)' }, { id: 'mobile-compact', label: 'Mobile Compact' },
  { id: 'tablet-split', label: 'Tablet Split' }, { id: 'desktop-standard', label: 'Desktop Standard' },
  { id: 'desktop-wide', label: 'Desktop Wide' }, { id: 'tv-compact', label: 'TV Compact' }, { id: 'tv-10ft', label: 'TV 10ft' },
]);

/** Projects resolved Display Matrix layout chrome and dogfood container bounds onto shell & nav. */
export function syncShellDisplayLayout(shellEl: HTMLElement, navEl: SbcSideNav | null, l: ResolvedDisplayLayout): void {
  shellEl.setAttribute?.('data-nav-layout', l.sideNavLayout);
  if (navEl) { navEl.layout = l.sideNavLayout; navEl.setAttribute?.('layout', l.sideNavLayout); navEl.collapsible = l.sideNavLayout === 'drawer'; }

  const active = !l.strictBinding && l.isOverridden && l.width > 0;
  for (const [k, v] of [['max-width', `${l.width}px`], ['margin-inline', 'auto']] as const) {
    if (active) shellEl.style?.setProperty?.(k, v);
    else shellEl.style?.removeProperty?.(k);
  }
  if (active) shellEl.setAttribute?.('data-dogfood-preview', 'true');
  else shellEl.removeAttribute?.('data-dogfood-preview');
}

/** Builds the `DevToolsLayoutControl` snapshot from the active Display Matrix controller. */
export function buildComposerLayoutControl(displayMatrix: DisplayMatrixController): DevToolsLayoutControl {
  const l = displayMatrix.rawController.getLayout();
  return {
    activeMode: l.mode, navChrome: l.navChrome, strictBinding: l.strictBinding, isOverridden: l.isOverridden,
    overrideMode: l.strictBinding ? 'auto' : l.mode, scale01: l.scale01,
    containerWidth: l.containerWidth, containerHeight: l.containerHeight, modeOptions: COMPOSER_LAYOUT_MODES,
  };
}

/** Reads the active dark/light display theme from `docEl`. */
export const readThemeMode = (docEl: HTMLElement | null): 'dark' | 'light' =>
  (docEl?.getAttribute?.('data-theme') === 'light' ? 'light' : 'dark');

/** Applies dark or light display theme tokens to `docEl`, optionally persisting to `localStorage`. */
export function applyComposerDisplayTheme(docEl: HTMLElement | null, mode: 'dark' | 'light', persist = false): void {
  docEl?.setAttribute?.('data-theme', mode);
  if (docEl?.style) docEl.style.colorScheme = mode;

  if (persist) {
    try { localStorage.setItem(sbc.DEFAULT_DISPLAY_THEME_STORAGE_KEY, mode); } catch (err: unknown) {
      console.debug?.(err);
    }
    sbc.applyDisplayTheme(mode, sbc.DEFAULT_DISPLAY_THEME_STORAGE_KEY);
  }
  sbc.applyTheme(sbc.getActiveTheme().id, undefined, docEl);
}

/** Places `#bmsse-tour-slot` directly after `<sbc-hero>` on Home and hides it on all sub-views. */
export function repositionHomeTourSlot(view: string, viewHost: HTMLElement, tourSlot: HTMLElement | null): void {
  if (!tourSlot) return;

  tourSlot.hidden = view !== 'home';
  if (view === 'home' && typeof viewHost.insertBefore === 'function') {
    const hero = viewHost.querySelector?.('sbc-hero');
    if (hero?.nextSibling) viewHost.insertBefore(tourSlot, hero.nextSibling);
    else viewHost.appendChild(tourSlot);
  }
}

/** Handles `<sbc-side-nav>` `Lab ▾` consolidated utility actions (`toggle-theme`, `toggle-inspector`, `toggle-devtools`). */
export function handleNavUtilityAction(
  action: string | undefined,
  deps: { docEl: HTMLElement | null; layoutInspectorEl: { open: boolean } | null; devTools: { isOpen(): boolean; close(): void; toggle(): void }; tourEl: { completeStep?(id: string): void } | null; renderView: () => void },
): void {
  if (action === 'toggle-theme') {
    applyComposerDisplayTheme(deps.docEl, readThemeMode(deps.docEl) === 'light' ? 'dark' : 'light', true);
  } else if (action === 'toggle-inspector' && deps.layoutInspectorEl) {
    if (deps.devTools.isOpen()) deps.devTools.close();
    deps.layoutInspectorEl.open = !deps.layoutInspectorEl.open;
    deps.tourEl?.completeStep?.('inspector');
  } else if (action === 'toggle-devtools') {
    if (deps.layoutInspectorEl?.open) deps.layoutInspectorEl.open = false;
    deps.devTools.toggle();
  } else return;
  deps.renderView();
}

const PRIMARY_NAV_SECTIONS = new Set(['/', '/browse', '/libraries', '/live-tv', '/comics', '/watchlist', '/open-media', '/search', '/settings']);
const SHELL_SLICE_KEYS = ['catalog', 'liveTv', 'watchlist', 'watchHistory', 'settings', 'notifications', 'profiles', 'session', 'activeError', 'libraries', 'adminInfo'] as const;

/** Resolves the highlighted top-level nav path, preserving Live TV & Library context during playback/details. */
export function resolveComposerNavActivePath(
  route: RouteState,
  app: Pick<ComposerApp, 'backend' | 'playback' | 'store'>,
  lastSectionPath: string,
): { activePath: string; nextSectionPath: string } {
  const path = route.path || '/';
  const nextSectionPath = PRIMARY_NAV_SECTIONS.has(path) ? path : lastSectionPath;
  const caps = app.backend.capabilities;

  if (path.startsWith('/library/')) {
    return { activePath: caps.multiLibrary ? '/libraries' : '/browse', nextSectionPath: '/libraries' };
  }

  const isWatch = path.startsWith('/player/') || path.startsWith('/watch/');
  if (isWatch || path.startsWith('/details/')) {
    const sel = isWatch ? null : selectSelectedItemFromStore(app.store);
    const isLive = isWatch
      ? (selectPlaybackState(app.playback).isLive || String(route.params['id'] || '').startsWith('ch-'))
      : (Boolean(sel?.['isLive']) || String(sel?.['kind'] ?? '').toUpperCase() === 'LIVE');
    const activePath = (isLive || nextSectionPath === '/live-tv')
      ? (caps.liveTvEpg ? '/live-tv' : '/browse')
      : (nextSectionPath === '/libraries' && caps.multiLibrary)
        ? '/libraries'
        : (isWatch && (nextSectionPath === '/watchlist' || nextSectionPath === '/open-media')) ? nextSectionPath : '/browse';
    return { activePath, nextSectionPath };
  }

  return { activePath: path, nextSectionPath };
}

/** Returns true when a reactive store update modified only `playhead` without changing any shell-visible slice. */
export function isPlayheadOnlyTick(prev: ComposerState | null, next: ComposerState): boolean {
  return Boolean(prev && prev !== next && SHELL_SLICE_KEYS.every((k) => prev[k] === next[k]));
}

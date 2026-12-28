import * as sbc from 'shared-browser-client-components';
import type { RouteState } from '@build-once-spa/client-router';
import {
  SHELL_LAYOUT_MODE_OPTIONS,
  handleShellNavUtilityAction,
  resolveSideNavBinding,
  syncShellDisplayLayout as syncUiKitShellDisplayLayout,
  type DevToolsLayoutControl,
  type SbcSideNav,
  type ShellContainerElementLike,
} from '@openwebclient/ui-kit';
import { selectPlaybackState, selectSelectedItemFromStore } from '#selectors';
import type { ComposerApp, ComposerState, DisplayLayoutMode, DisplayMatrixController, ResolvedDisplayLayout } from '#types';

export { resolveSideNavBinding, SHELL_LAYOUT_MODE_OPTIONS };

const COMPOSER_MODE_TUPLES: ReadonlyArray<readonly [DisplayLayoutMode | 'auto', string]> = [
  ['auto', 'Auto (Matrix)'], ['mobile-compact', 'Mobile Compact'], ['tablet-split', 'Tablet Split'],
  ['desktop-standard', 'Desktop Standard'], ['desktop-wide', 'Desktop Wide'], ['tv-compact', 'TV Compact'], ['tv-10ft', 'TV 10ft'],
];

/** Selectable Display Matrix modes surfaced inside the DevTools drawer, derived from `@openwebclient/ui-kit`. */
export const COMPOSER_LAYOUT_MODES: ReadonlyArray<{ readonly id: DisplayLayoutMode | 'auto'; readonly label: string }> = Object.freeze(
  COMPOSER_MODE_TUPLES.map(([id, fallback]) => ({ id, label: SHELL_LAYOUT_MODE_OPTIONS.find((opt) => opt.id === id)?.label ?? fallback })),
);

function createShellContainerProxy(shellEl: HTMLElement): ShellContainerElementLike {
  return {
    style: {
      set maxWidth(value: string) { shellEl.style?.setProperty?.('max-width', value); },
      get maxWidth() { return shellEl.style?.maxWidth ?? ''; },
      set marginInline(value: string) { shellEl.style?.setProperty?.('margin-inline', value); },
      get marginInline() { return shellEl.style?.marginInline ?? ''; },
      removeProperty: (prop: string) => { shellEl.style?.removeProperty?.(prop); },
    },
    setAttribute: (name: string, value: string) => { shellEl.setAttribute?.(name, value); },
    removeAttribute: (name: string) => { shellEl.removeAttribute?.(name); },
  };
}

/** Projects resolved Display Matrix layout chrome and dogfood container bounds onto shell & nav. */
export function syncShellDisplayLayout(shellEl: HTMLElement, navEl: SbcSideNav | null, l: ResolvedDisplayLayout): void {
  syncUiKitShellDisplayLayout(createShellContainerProxy(shellEl), navEl, {
    navChrome: l.navChrome,
    strictBinding: l.strictBinding,
    overrideSource: l.overrideSource,
    isOverridden: l.isOverridden,
    containerWidth: l.width,
  });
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
  handleShellNavUtilityAction(action, {
    toggleTheme: () => applyComposerDisplayTheme(deps.docEl, readThemeMode(deps.docEl) === 'light' ? 'dark' : 'light', true),
    layoutInspectorEl: deps.layoutInspectorEl,
    devTools: deps.devTools,
    onInspectorOpen: () => deps.tourEl?.completeStep?.('inspector'),
    renderView: deps.renderView,
  });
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

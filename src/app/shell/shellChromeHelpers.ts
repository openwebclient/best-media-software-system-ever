import type { RouteState } from '@build-once-spa/client-router';
import {
  SHELL_LAYOUT_MODE_OPTIONS,
  handleShellNavUtilityAction,
  syncShellDisplayLayout as syncUiKitShellDisplayLayout,
  type DevToolsLayoutControl,
} from '@openwebclient/ui-chrome';
import type { SbcSideNav } from '@openwebclient/ui-kit';
import { SBC_TAGS } from '@openwebclient/ui-tokens/tags';
import * as uiTokens from '@openwebclient/ui-tokens';
import { selectPlaybackState, selectSelectedItemFromStore } from '#selectors';
import type { ComposerApp, ComposerState, DisplayLayoutMode, DisplayMatrixController, ResolvedDisplayLayout } from '#types';

/** Updates the document's radiant sun-crest SVG `<link rel="icon">` stop colors to match the active theme. */
export const syncThemeFavicon = (
  p: { readonly primary: string; readonly primaryHover?: string },
  doc: { querySelector?(s: string): { href?: string } | null } | null = null,
): string | null => {
  const l = doc?.querySelector?.('link[rel="icon"]'), h = l?.href;
  if (!h?.includes('svg') || !l) return null;
  let i = 0;
  return (l.href = h.replace(/%23[0-9a-f]+/gi, () => (i++ ? p.primary : p.primaryHover || p.primary).replace('#', '%23')));
};

const isComposerMode = (
  opt: { readonly id: string; readonly label: string },
): opt is { readonly id: DisplayLayoutMode | 'auto'; readonly label: string } => opt.id !== 'mobile-landscape';

/** Selectable Display Matrix modes surfaced inside the DevTools drawer, derived from `@openwebclient/ui-kit`. */
export const COMPOSER_LAYOUT_MODES: ReadonlyArray<{ readonly id: DisplayLayoutMode | 'auto'; readonly label: string }> = Object.freeze(
  SHELL_LAYOUT_MODE_OPTIONS.filter(isComposerMode),
);

/** Projects resolved Display Matrix layout chrome and dogfood container bounds onto shell & nav. */
export const syncShellDisplayLayout = (shellEl: HTMLElement, navEl: SbcSideNav | null, l: ResolvedDisplayLayout): void => {
  if (shellEl.style) syncUiKitShellDisplayLayout(shellEl, navEl, { ...l, containerWidth: l.width });
};

/** Builds the `DevToolsLayoutControl` snapshot from the active Display Matrix controller. */
export const buildComposerLayoutControl = (displayMatrix: DisplayMatrixController): DevToolsLayoutControl => {
  const l = displayMatrix.rawController.getLayout();
  return {
    activeMode: l.mode, navChrome: l.navChrome, strictBinding: l.strictBinding, isOverridden: l.isOverridden,
    overrideMode: l.strictBinding ? 'auto' : l.mode, scale01: l.scale01,
    containerWidth: l.containerWidth, containerHeight: l.containerHeight, modeOptions: COMPOSER_LAYOUT_MODES,
  };
};

/** Reads the active dark/light display theme from `docEl`. */
export const readThemeMode = (docEl: HTMLElement | null): 'dark' | 'light' =>
  (docEl?.getAttribute?.('data-theme') === 'light' ? 'light' : 'dark');

/** Applies dark or light display theme tokens to `docEl`, optionally persisting to `localStorage`. */
export const applyComposerDisplayTheme = (docEl: HTMLElement | null, mode: 'dark' | 'light', persist = false): void => {
  docEl?.setAttribute?.('data-theme', mode);
  if (docEl?.style) docEl.style.colorScheme = mode;
  if (persist) uiTokens.applyDisplayTheme(mode, uiTokens.DEFAULT_DISPLAY_THEME_STORAGE_KEY);
  syncThemeFavicon(uiTokens.applyTheme(uiTokens.getActiveTheme().id, undefined, docEl).palette, docEl?.ownerDocument ?? null);
};

/** Places `#bmsse-tour-slot` directly after `<sbc-hero>` on Home and hides it on all sub-views. */
export const repositionHomeTourSlot = (view: string, viewHost: HTMLElement, tourSlot: HTMLElement | null): void => {
  if (!tourSlot) return;

  tourSlot.hidden = view !== 'home';
  if (view === 'home' && typeof viewHost.insertBefore === 'function') {
    viewHost.insertBefore(tourSlot, viewHost.querySelector?.(SBC_TAGS.HERO)?.nextSibling ?? null);
  }
};

/** Handles `<sbc-side-nav>` `Lab ▾` consolidated utility actions (`toggle-theme`, `toggle-inspector`, `toggle-devtools`). */
export const handleNavUtilityAction = (
  action: string | undefined,
  deps: { docEl: HTMLElement | null; layoutInspectorEl: { open: boolean } | null; devTools: { isOpen(): boolean; close(): void; toggle(): void }; tourEl: { completeStep?(id: string): void } | null; renderView: () => void },
): void => {
  handleShellNavUtilityAction(action, {
    ...deps,
    toggleTheme: () => applyComposerDisplayTheme(deps.docEl, readThemeMode(deps.docEl) === 'light' ? 'dark' : 'light', true),
    onInspectorOpen: () => deps.tourEl?.completeStep?.('inspector'),
  });
};

const PRIMARY_NAV_SECTIONS = new Set(['/', '/browse', '/libraries', '/live-tv', '/comics', '/watchlist', '/open-media', '/search', '/settings']);
const SHELL_SLICE_KEYS = ['catalog', 'liveTv', 'watchlist', 'watchHistory', 'settings', 'notifications', 'profiles', 'session', 'activeError', 'libraries', 'adminInfo'] as const;

/** Resolves the highlighted top-level nav path, preserving Live TV & Library context during playback/details. */
export const resolveComposerNavActivePath = (
  route: RouteState,
  app: Pick<ComposerApp, 'backend' | 'playback' | 'store'>,
  lastSectionPath: string,
): { activePath: string; nextSectionPath: string } => {
  const path = route.path || '/', nextSectionPath = PRIMARY_NAV_SECTIONS.has(path) ? path : lastSectionPath, caps = app.backend.capabilities;
  if (path.startsWith('/library/')) return { activePath: caps.multiLibrary ? '/libraries' : '/browse', nextSectionPath: '/libraries' };

  const isWatch = path.startsWith('/player/') || path.startsWith('/watch/');
  if (isWatch || path.startsWith('/details/')) {
    const sel = isWatch ? null : selectSelectedItemFromStore(app.store);
    const isLive = isWatch
      ? (selectPlaybackState(app.playback).isLive || String(route.params['id'] || '').startsWith('ch-'))
      : (Boolean(sel?.['isLive']) || String(sel?.['kind'] ?? '').toUpperCase() === 'LIVE');
    const activePath = (isLive || nextSectionPath === '/live-tv')
      ? (caps.liveTvEpg ? '/live-tv' : '/browse')
      : (nextSectionPath === '/libraries' && caps.multiLibrary) ? '/libraries'
        : (isWatch && (nextSectionPath === '/watchlist' || nextSectionPath === '/open-media')) ? nextSectionPath : '/browse';
    return { activePath, nextSectionPath };
  }
  return { activePath: path, nextSectionPath };
};

/** Returns true when a reactive store update modified only `playhead` without changing any shell-visible slice. */
export const isPlayheadOnlyTick = (prev: ComposerState | null, next: ComposerState): boolean => {
  return Boolean(prev && prev !== next && SHELL_SLICE_KEYS.every((k) => prev[k] === next[k]));
};

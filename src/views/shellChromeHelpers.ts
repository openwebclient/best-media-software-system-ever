import * as sbc from 'shared-browser-client-components';
import type { DevToolsLayoutControl, SbcSideNav } from 'shared-browser-client-components';
import type { DisplayMatrixController, ResolvedDisplayLayout } from './displayMatrix.ts';

/** Selectable Display Matrix modes surfaced inside the DevTools drawer. */
export const COMPOSER_LAYOUT_MODES = Object.freeze([
  { id: 'auto', label: 'Auto (Matrix)' }, { id: 'mobile-compact', label: 'Mobile Compact' },
  { id: 'tablet-split', label: 'Tablet Split' }, { id: 'desktop-standard', label: 'Desktop Standard' },
  { id: 'desktop-wide', label: 'Desktop Wide' }, { id: 'tv-compact', label: 'TV Compact' }, { id: 'tv-10ft', label: 'TV 10ft' },
]);

/** Projects resolved Display Matrix layout chrome and dogfood container bounds onto shell & nav. */
export function syncShellDisplayLayout(shellEl: HTMLElement, navEl: SbcSideNav | null, l: ResolvedDisplayLayout): void {
  shellEl.setAttribute?.('data-nav-layout', l.sideNavLayout);
  if (navEl) { navEl.layout = l.sideNavLayout; navEl.setAttribute?.('layout', l.sideNavLayout); navEl.collapsible = l.sideNavLayout === 'drawer'; }

  if (!l.strictBinding && l.isOverridden && l.width > 0) {
    shellEl.style?.setProperty?.('max-width', `${l.width}px`);
    shellEl.style?.setProperty?.('margin-inline', 'auto');
    shellEl.setAttribute?.('data-dogfood-preview', 'true');
  } else {
    shellEl.style?.removeProperty?.('max-width');
    shellEl.style?.removeProperty?.('margin-inline');
    shellEl.removeAttribute?.('data-dogfood-preview');
  }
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

/** Applies dark or light display theme tokens to `docEl`, optionally persisting to `localStorage`. */
export function applyComposerDisplayTheme(docEl: HTMLElement | null, mode: 'dark' | 'light', persist = false): void {
  docEl?.setAttribute?.('data-theme', mode);
  if (docEl?.style) docEl.style.colorScheme = mode;

  if (persist) {
    try { localStorage.setItem(sbc.DEFAULT_DISPLAY_THEME_STORAGE_KEY, mode); } catch { /* storage unavailable */ }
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
    applyComposerDisplayTheme(deps.docEl, deps.docEl?.getAttribute?.('data-theme') === 'light' ? 'dark' : 'light', true);
    deps.renderView();
  } else if (action === 'toggle-inspector' && deps.layoutInspectorEl) {
    if (deps.devTools.isOpen()) deps.devTools.close();
    deps.layoutInspectorEl.open = !deps.layoutInspectorEl.open;
    deps.tourEl?.completeStep?.('inspector');
    deps.renderView();
  } else if (action === 'toggle-devtools') {
    if (deps.layoutInspectorEl?.open) deps.layoutInspectorEl.open = false;
    deps.devTools.toggle();
    deps.renderView();
  }
}

import * as sbc from 'shared-browser-client-components';
import type { SbcDevToolsOverlay } from 'shared-browser-client-components';
import type { ComposerApp } from '../types.ts';
import type { DisplayMatrixController } from './displayMatrix.ts';
import { createEventBinder } from './eventBinder.ts';

/** Callbacks injected into `mountDevToolsAndAutomation` for Theme, Target, Source, Display Matrix, and focus-trap wiring. */
export interface ComposerDevToolsOptions {
  overlayEl?: SbcDevToolsOverlay | null;
  displayMatrix?: DisplayMatrixController | null;
  shellEl?: HTMLElement | null;
  getCapabilitySummary?: () => string;
  getTelemetrySnapshot?: () => Record<string, unknown>;
  onSelectTheme?: ((themeId: string) => void) | null;
  onSelectTarget?: ((targetId: string) => void) | null;
  onSelectBackend?: ((flavor: string) => void) | null;
  onToggleOpen?: ((open: boolean, overlay: SbcDevToolsOverlay) => void) | null;
  onFlagToggle?: ((key: string, value: unknown) => void) | null;
}

const BACKEND_OPTIONS = Object.freeze([
  { id: 'jellyfin', label: 'Jellyfin Server' },
  { id: 'ott', label: 'Streaming OTT' },
]);

/**
 * Mounts the production-blended `sbc-devtools-overlay` (Theme, Target, Source, Flags, Telemetry)
 * and installs the Suitest/Appium/Playwright automation bridge with symmetric cleanup.
 */
export function mountDevToolsAndAutomation(
  app: ComposerApp,
  rootContainer: HTMLElement,
  opts: ComposerDevToolsOptions = {},
): { sync(): void; toggle(): void; isOpen(): boolean; close(): void; teardown(): void } {
  const recentEvents: Array<{ eventName: string; timestamp: number }> = [];
  const offBus = app.eventBus.on('*', (ev) => {
    const evObj = ev && typeof ev === 'object' ? (ev as { type?: string }) : null;
    recentEvents.push({ eventName: String(evObj?.type || 'event'), timestamp: Date.now() });
    if (recentEvents.length > 20) recentEvents.shift();
  });

  const overlay = opts.overlayEl ?? (rootContainer.ownerDocument?.createElement?.('sbc-devtools-overlay') as SbcDevToolsOverlay | undefined);
  if (overlay && !opts.overlayEl) rootContainer.appendChild(overlay);

  function sync(): void {
    const route = app.router.getCurrent();
    app.seo.apply({ title: route.matched?.view ? route.matched.view.toUpperCase() : 'Home', description: `${app.targetConfig.displayName} (${app.backend.id})` });
    if (!overlay) return;

    overlay.snapshot = {
      targetId: app.deviceContext.targetId,
      targetOptions: opts.onSelectTarget ? sbc.DEVICE_TARGET_OPTIONS.map(({ id, label }) => ({ id, label })) : undefined,
      themeId: sbc.getActiveTheme().id,
      themeOptions: opts.onSelectTheme ? sbc.listThemePresets().map(({ id, label }) => ({ id, label })) : undefined,
      backendId: app.backend.id, backendFlavor: app.backend.flavor ?? 'jellyfin',
      backendOptions: opts.onSelectBackend ? BACKEND_OPTIONS : undefined,
      capabilitySummary: opts.getCapabilitySummary?.(), route: route.path, basePath: app.router.basePath,
      flags: app.featureFlags.getAll(),
      qos: { status: app.playback.getState().status, strictBinding: opts.displayMatrix?.getCurrent().strictBinding, ...(opts.getTelemetrySnapshot?.() ?? {}) },
      recentEvents,
    };
  }

  const emitState = (open: boolean, teardown = false): void => {
    if (!opts.displayMatrix || typeof CustomEvent !== 'function') return;
    rootContainer.dispatchEvent?.(new CustomEvent('bmsse-devtools-state', {
      detail: { open, teardown, displayMatrix: opts.displayMatrix, shellEl: opts.shellEl ?? null, setStrictFlag: (v: boolean) => { app.featureFlags.setOverride('displayMatrix.strictBinding', v); sync(); } },
    }));
  };

  const { on, unbind } = createEventBinder(rootContainer);
  on<{ key?: string; value?: unknown }>('sbc-devtools-flag-toggle', (d) => { if (d?.key) { app.featureFlags.setOverride(d.key, d.value); opts.onFlagToggle?.(d.key, d.value); sync(); emitState(Boolean(overlay?.open)); } });
  on<{ themeId?: string }>('sbc-devtools-theme-change', (d) => { if (d?.themeId) { opts.onSelectTheme?.(d.themeId); sync(); } });
  on<{ targetId?: string }>('sbc-devtools-target-change', (d) => { if (d?.targetId) opts.onSelectTarget?.(d.targetId); });
  on<{ flavor?: string }>('sbc-devtools-source-change', (d) => { if (d?.flavor) opts.onSelectBackend?.(d.flavor); });
  on<{ open?: boolean }>('sbc-devtools-toggle', (d) => { const o = Boolean(d?.open); emitState(o); if (overlay) opts.onToggleOpen?.(o, overlay); });

  const automation = sbc.installAutomationBridge({
    target: {
      getRoute: () => app.router.getCurrent().path, getFocusedId: () => app.inputManager.getFocusedId(),
      getPlaybackMetrics: () => ({ status: app.playback.getState().status }),
      getFeatureFlags: () => app.featureFlags.getAll(),
      dispatchRemoteKey: (key, keyCode) => app.inputManager.handleKeyEvent({ key, keyCode }),
    },
  });

  const setOpen = (next: boolean): void => {
    emitState(next);
    if (!overlay) return;
    overlay.open = next;
    opts.onToggleOpen?.(next, overlay);
  };

  sync();

  return {
    sync: () => { sync(); emitState(Boolean(overlay?.open)); },
    toggle: () => setOpen(!overlay?.open),
    isOpen: () => Boolean(overlay?.open),
    close: () => setOpen(false),
    teardown() { emitState(false, true); offBus(); unbind(); automation.uninstall(); },
  };
}

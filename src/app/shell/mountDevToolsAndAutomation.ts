import { installAutomationBridge } from '@openwebclient/platform';
import type { DevToolsLayoutControl, SbcDevToolsOverlay } from '@openwebclient/ui-chrome';
import * as tok from '@openwebclient/ui-tokens';
import { selectPlaybackState } from '#selectors';
import type { ComposerApp } from '#types';
import { readOptString } from '#utils';
import { createEventBinder } from '../controllers/eventBinder.ts';
import type { DisplayMatrixController } from "#types";

/** Callbacks injected into `mountDevToolsAndAutomation` for Theme, Target, Source, Display Matrix, and focus-trap wiring. */
export interface ComposerDevToolsOptions {
  overlayEl?: SbcDevToolsOverlay | null;
  displayMatrix?: DisplayMatrixController | null;
  shellEl?: HTMLElement | null;
  getCapabilitySummary?: () => string;
  getLayoutControl?: () => DevToolsLayoutControl;
  getTelemetrySnapshot?: () => Record<string, unknown>;
  onSelectTheme?: ((themeId: string) => void) | null;
  onSelectTarget?: ((targetId: string) => void) | null;
  onSelectBackend?: ((flavor: string) => void) | null;
  onToggleOpen?: ((open: boolean, overlay: SbcDevToolsOverlay) => void) | null;
  onFlagToggle?: ((key: string, value: unknown) => void) | null;
  onToggleLayoutStrict?: ((enabled: boolean) => void) | null;
  onSelectLayoutMode?: ((mode: string) => void) | null;
  onSelectLayoutScale?: ((scale01: number) => void) | null;
}

const BACKEND_OPTIONS = [
  { id: 'jellyfin', label: 'Jellyfin Server' },
  { id: 'ott', label: 'Streaming OTT' },
];

/**
 * Mounts the production-blended `sbc-devtools-overlay` (Theme, Target, Source, Flags, Telemetry)
 * and installs the Suitest/Appium/Playwright automation bridge with symmetric cleanup.
 */
export const mountDevToolsAndAutomation = (
  app: ComposerApp,
  rootContainer: HTMLElement,
  opts: ComposerDevToolsOptions = {},
): { sync(): void; toggle(): void; isOpen(): boolean; close(): void; teardown(): void } => {
  const recentEvents: Array<{ eventName: string; timestamp: number }> = [];
  const offBus = app.eventBus.on('*', (ev) => {
    recentEvents.push({ eventName: readOptString(ev, 'type') || 'event', timestamp: Date.now() });
    if (recentEvents.length > 20) recentEvents.shift();
  });

  const overlay = opts.overlayEl ?? rootContainer.ownerDocument?.createElement?.('sbc-devtools-overlay');
  if (overlay && !opts.overlayEl) rootContainer.appendChild(overlay);

  const sync = (): void => {
    const route = app.router.getCurrent();
    app.seo.apply({ title: route.matched?.view ? route.matched.view.toUpperCase() : 'Home', description: `${app.targetConfig.displayName} (${app.backend.id})` });
    if (!overlay) return;

    const capabilitySummary = opts.getCapabilitySummary?.(), layoutControl = opts.getLayoutControl?.();
    const toOpts = (xs: ReadonlyArray<{ id: string; label: string }>) => xs.map(({ id, label }) => ({ id, label }));
    overlay.snapshot = {
      targetId: app.deviceContext.targetId,
      ...(opts.onSelectTarget ? { targetOptions: toOpts(tok.DEVICE_TARGET_OPTIONS) } : {}),
      themeId: tok.getActiveTheme().id,
      ...(opts.onSelectTheme ? { themeOptions: toOpts(tok.listThemePresets()) } : {}),
      backendId: app.backend.id, backendFlavor: app.backend.flavor ?? 'jellyfin',
      ...(opts.onSelectBackend ? { backendOptions: BACKEND_OPTIONS } : {}),
      ...(capabilitySummary !== undefined ? { capabilitySummary } : {}),
      ...(layoutControl !== undefined ? { layoutControl } : {}),
      route: route.path, basePath: app.router.basePath,
      flags: app.featureFlags.getAll(),
      qos: { status: selectPlaybackState(app.playback).status, strictBinding: opts.displayMatrix?.getCurrent().strictBinding, ...(opts.getTelemetrySnapshot?.() ?? {}) },
      recentEvents,
    };
  };

  const { on, unbind } = createEventBinder(rootContainer);
  const onDt = <T>(ev: string, fn: (d: T) => void, doSync = true) =>
    on<T>(`sbc-devtools-${ev}`, (d) => { fn(d); if (doSync) sync(); });

  onDt<{ key?: string; value?: unknown }>('flag-toggle', (d) => { if (d?.key) { app.featureFlags.setOverride(d.key, d.value); opts.onFlagToggle?.(d.key, d.value); } });
  onDt<{ themeId?: string }>('theme-change', (d) => { if (d?.themeId) opts.onSelectTheme?.(d.themeId); });
  onDt<{ targetId?: string }>('target-change', (d) => { if (d?.targetId) opts.onSelectTarget?.(d.targetId); }, false);
  onDt<{ flavor?: string }>('source-change', (d) => { if (d?.flavor) opts.onSelectBackend?.(d.flavor); }, false);
  onDt<{ open?: boolean }>('toggle', (d) => { if (overlay) opts.onToggleOpen?.(Boolean(d?.open), overlay); }, false);

  onDt<{ strictBinding?: boolean }>('layout-strict', (d) => { if (typeof d?.strictBinding === 'boolean') opts.onToggleLayoutStrict?.(d.strictBinding); });
  onDt<{ mode?: string }>('layout-mode', (d) => { if (typeof d?.mode === 'string') opts.onSelectLayoutMode?.(d.mode); });
  onDt<{ scale01?: number }>('layout-scale', (d) => { if (typeof d?.scale01 === 'number') opts.onSelectLayoutScale?.(d.scale01); });

  const automation = installAutomationBridge({
    target: {
      getRoute: () => app.router.getCurrent().path, getFocusedId: () => app.inputManager.getFocusedId(),
      getPlaybackMetrics: () => ({ status: selectPlaybackState(app.playback).status }),
      getFeatureFlags: () => app.featureFlags.getAll(),
      dispatchRemoteKey: (key, keyCode) => app.inputManager.handleKeyEvent({
        key,
        ...(keyCode !== undefined ? { keyCode } : {}),
      }),
    },
  });

  const setOpen = (next: boolean): void => {
    if (!overlay) return;
    overlay.open = next;
    opts.onToggleOpen?.(next, overlay);
  };

  sync();

  return {
    sync,
    toggle: () => setOpen(!overlay?.open),
    isOpen: () => Boolean(overlay?.open),
    close: () => setOpen(false),
    teardown() { offBus(); unbind(); automation.uninstall(); },
  };
};

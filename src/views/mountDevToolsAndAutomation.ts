import {
  DEVICE_TARGET_OPTIONS,
  getActiveTheme,
  installAutomationBridge,
  listThemePresets,
  type SbcDevToolsOverlay,
} from 'shared-browser-client-components';
import type { ComposerApp } from '../types.ts';

/** Callbacks injected into `mountDevToolsAndAutomation` for Theme, Target, Source, and focus-trap wiring. */
export interface ComposerDevToolsOptions {
  overlayEl?: SbcDevToolsOverlay | null;
  getCapabilitySummary?: () => string;
  getTelemetrySnapshot?: () => Record<string, unknown>;
  onSelectTheme?: ((themeId: string) => void) | null;
  onSelectTarget?: ((targetId: string) => void) | null;
  onSelectBackend?: ((flavor: string) => void) | null;
  onToggleOpen?: ((open: boolean, overlay: SbcDevToolsOverlay) => void) | null;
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

  const overlay =
    opts.overlayEl ??
    (rootContainer.ownerDocument?.createElement?.('sbc-devtools-overlay') as SbcDevToolsOverlay | undefined);
  if (overlay && !opts.overlayEl) rootContainer.appendChild(overlay);

  function sync(): void {
    const route = app.router.getCurrent();
    app.seo.apply({
      title: route.matched?.view ? `${route.matched.view.toUpperCase()}` : 'Home',
      description: `${app.targetConfig.displayName} (${app.backend.id})`,
    });

    if (!overlay) return;
    overlay.snapshot = {
      targetId: app.deviceContext.targetId,
      targetOptions: opts.onSelectTarget ? DEVICE_TARGET_OPTIONS.map((t) => ({ id: t.id, label: t.label })) : undefined,
      themeId: getActiveTheme().id,
      themeOptions: opts.onSelectTheme ? listThemePresets().map((p) => ({ id: p.id, label: p.label })) : undefined,
      backendId: app.backend.id,
      backendFlavor: app.backend.flavor ?? 'jellyfin',
      backendOptions: opts.onSelectBackend ? BACKEND_OPTIONS : undefined,
      capabilitySummary: opts.getCapabilitySummary?.(),
      route: route.path,
      basePath: app.router.basePath,
      flags: app.featureFlags.getAll(),
      qos: { status: app.playback.getState().status, ...(opts.getTelemetrySnapshot?.() ?? {}) },
      recentEvents,
    };
  }

  const onFlagToggle: EventListener = (ev) => {
    const detail = (ev as CustomEvent<{ key?: string; value?: unknown }>).detail;
    if (detail?.key) {
      app.featureFlags.setOverride(detail.key, detail.value);
      sync();
    }
  };

  const onThemeChange: EventListener = (ev) => {
    const themeId = (ev as CustomEvent<{ themeId?: string }>).detail?.themeId;
    if (themeId) {
      opts.onSelectTheme?.(themeId);
      sync();
    }
  };

  const onTargetChange: EventListener = (ev) => {
    const targetId = (ev as CustomEvent<{ targetId?: string }>).detail?.targetId;
    if (targetId) opts.onSelectTarget?.(targetId);
  };

  const onSourceChange: EventListener = (ev) => {
    const flavor = (ev as CustomEvent<{ flavor?: string }>).detail?.flavor;
    if (flavor) opts.onSelectBackend?.(flavor);
  };

  const onToggle: EventListener = (ev) => {
    const open = Boolean((ev as CustomEvent<{ open?: boolean }>).detail?.open);
    if (overlay) opts.onToggleOpen?.(open, overlay);
  };

  rootContainer.addEventListener('sbc-devtools-flag-toggle', onFlagToggle);
  rootContainer.addEventListener('sbc-devtools-theme-change', onThemeChange);
  rootContainer.addEventListener('sbc-devtools-target-change', onTargetChange);
  rootContainer.addEventListener('sbc-devtools-source-change', onSourceChange);
  rootContainer.addEventListener('sbc-devtools-toggle', onToggle);

  const automation = installAutomationBridge({
    target: {
      getRoute: () => app.router.getCurrent().path,
      getFocusedId: () => app.inputManager.getFocusedId(),
      getPlaybackMetrics: () => ({ status: app.playback.getState().status }),
      getFeatureFlags: () => app.featureFlags.getAll(),
      dispatchRemoteKey: (key, keyCode) => app.inputManager.handleKeyEvent({ key, keyCode }),
    },
  });

  sync();

  return {
    sync,
    toggle: () => {
      if (!overlay) return;
      overlay.open = !overlay.open;
      opts.onToggleOpen?.(overlay.open, overlay);
    },
    isOpen: () => Boolean(overlay?.open),
    close: () => {
      if (!overlay) return;
      overlay.open = false;
      opts.onToggleOpen?.(false, overlay);
    },
    teardown() {
      offBus();

      rootContainer.removeEventListener('sbc-devtools-flag-toggle', onFlagToggle);
      rootContainer.removeEventListener('sbc-devtools-theme-change', onThemeChange);
      rootContainer.removeEventListener('sbc-devtools-target-change', onTargetChange);
      rootContainer.removeEventListener('sbc-devtools-source-change', onSourceChange);
      rootContainer.removeEventListener('sbc-devtools-toggle', onToggle);

      automation.uninstall();
    },
  };
}

import {
  installAutomationBridge,
  type SbcDevToolsOverlay,
} from 'shared-browser-client-components';
import type { ComposerApp } from '../types.ts';

/**
 * Mounts the opt-in `sbc-devtools-overlay` and installs the Suitest/Appium/Playwright
 * automation bridge (`__OPENCLIENT_AUTOMATION__`) with symmetric cleanup.
 */
export function mountDevToolsAndAutomation(
  app: ComposerApp,
  rootContainer: HTMLElement,
): { sync(): void; teardown(): void } {
  const recentEvents: Array<{ eventName: string; timestamp: number }> = [];
  const offBus = app.eventBus.on('*', (ev) => {
    const evObj = ev && typeof ev === 'object' ? (ev as { type?: string }) : null;
    recentEvents.push({ eventName: String(evObj?.type || 'event'), timestamp: Date.now() });
    if (recentEvents.length > 20) recentEvents.shift();
  });

  const overlay = rootContainer.ownerDocument?.createElement?.('sbc-devtools-overlay') as
    | SbcDevToolsOverlay
    | undefined;
  if (overlay) {
    rootContainer.appendChild(overlay);
  }

  function sync(): void {
    const route = app.router.getCurrent();
    app.seo.apply({
      title: route.matched?.view ? `${route.matched.view.toUpperCase()}` : 'Home',
      description: `${app.targetConfig.displayName} (${app.backend.id})`,
    });
    if (overlay) {
      overlay.snapshot = {
        targetId: app.deviceContext.targetId,
        backendId: app.backend.id,
        basePath: app.router.basePath,
        flags: app.featureFlags.getAll(),
        qos: { status: app.playback.getState().status },
        recentEvents,
      };
    }
  }

  const onFlagToggle: EventListener = (ev) => {
    const detail = (ev as CustomEvent<{ key?: string; value?: unknown }>).detail;
    if (detail?.key) {
      app.featureFlags.setOverride(detail.key, detail.value);
      sync();
    }
  };
  rootContainer.addEventListener('sbc-devtools-flag-toggle', onFlagToggle);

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
    teardown() {
      offBus();
      rootContainer.removeEventListener('sbc-devtools-flag-toggle', onFlagToggle);
      automation.uninstall();
    },
  };
}

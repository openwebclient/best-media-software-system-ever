import { createEventBinder, postServiceWorkerMessage, type SharedEventBinder } from '@openwebclient/app-kit/shell';
import { createShellKeyHandler as createSharedShellKeyHandler } from '@openwebclient/app-kit/shell/keys';
import type { SbcSideNav } from '@openwebclient/ui-kit';
import { STORE_ACTIONS, type ComposerApp } from '#types';
import { isRecord } from '#utils';

export { createEventBinder };

/** Bound CustomEvent registrar and symmetric cleanup function returned by `createEventBinder`. */
export type EventBinder = SharedEventBinder;

/** Posts an offline media cache control message to the active service worker when available. */
export const postSw = postServiceWorkerMessage;

/** Dependencies required to handle global shell keyboard, Shadow-DOM typing guards, and LRUD remote keys. */
export interface ShellKeyHandlerDeps {
  app: ComposerApp;
  navEl: SbcSideNav | null;
  devTools: { toggle(): void; isOpen(): boolean; close(): void };
  spatialNav: { move(dir: 'up' | 'down' | 'left' | 'right'): unknown };
  layoutInspectorEl?: { open: boolean } | null;
  onSearchShortcut?: (() => void) | null;
}

/** Shared telemetry, navigation, and notification helpers for view event binders. */
export const createBinderActions = (app: Pick<ComposerApp, 'store' | 'router' | 'telemetry'>) => ({
  tr: (event: string, data?: object): void => { app.telemetry?.track(event, isRecord(data) ? data : {}); },
  nav: (path: string): void => { app.router.navigate(path); },
  notify: (message: string): void => { pushNotification(app, message); },
});

/** Shared library-scan feedback helper for admin dashboard and server admin console binders. */
export const runLibraryScanFeedback = (
  app: Pick<ComposerApp, 'triggerLibraryScan'>,
  runFb: (key: string, target: { tag: string; selector: string }, busyLabel: string, action: () => Promise<void>, onError: (message: string) => void) => Promise<void>,
  tr: (event: string, data?: object) => void,
  notify: (message: string) => void,
  tag: string,
  selector: string,
): Promise<void> => runFb(
  'admin:refresh-library',
  { tag, selector },
  'Scanning…',
  async () => { await app.triggerLibraryScan(); },
  (error) => { tr('admin:library_scan_failed', { error }); notify(`Library scan failed: ${error}`); },
);

/** Pushes a user-visible toast notification through the composer reactive store. */
export const pushNotification = (app: Pick<ComposerApp, 'store'>, message: string): void => {
  app.store.dispatch(STORE_ACTIONS.NOTIFICATION_PUSH, { message });
};

/** Creates the Shadow-DOM-safe keyboard and Smart TV LRUD navigation event handler for the shell. */
export const createShellKeyHandler = ({ app, navEl, devTools, spatialNav, layoutInspectorEl, onSearchShortcut }: ShellKeyHandlerDeps): EventListener => {
  const fn = createSharedShellKeyHandler({
    getInputManager: () => app.inputManager,
    spatialNav,
    router: app.router,
    devTools,
    getLayoutInspectorEl: () => layoutInspectorEl,
    getNavEl: () => navEl,
    getSearchViewEl: () => ({ focusInput: () => onSearchShortcut?.() }),
  });
  return (event) => { Reflect.apply(fn, undefined, [event]); };
};

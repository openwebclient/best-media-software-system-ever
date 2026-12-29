import type { KeyEventLike } from '@openwebclient/platform';
import type { SbcSideNav } from '@openwebclient/ui-kit';
import type { ComposerApp } from '#types';
import { isRecord } from '#utils';

/** Bound CustomEvent registrar and symmetric cleanup function returned by `createEventBinder`. */
export interface EventBinder {
  on<T = Record<string, unknown>>(eventName: string, handler: (detail: T) => void | Promise<void>, render?: boolean): void;
  unbind(): void;
}

/** Dependencies required to handle global shell keyboard, Shadow-DOM typing guards, and LRUD remote keys. */
export interface ShellKeyHandlerDeps {
  app: ComposerApp;
  navEl: SbcSideNav | null;
  devTools: { toggle(): void; isOpen(): boolean; close(): void };
  spatialNav: { move(dir: 'up' | 'down' | 'left' | 'right'): unknown };
  layoutInspectorEl?: { open: boolean } | null;
  onSearchShortcut?: (() => void) | null;
}

const DIR_MAP: Readonly<Record<string, 'up' | 'down' | 'left' | 'right'>> = {
  up: 'up', down: 'down', left: 'left', right: 'right',
};
const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

const readKeyTarget = (event: Event) => {
  const g = (k: string): unknown => Reflect.get(event, k), key = g('key'), code = g('keyCode'), composed = g('composedPath');
  const first = typeof composed === 'function' ? Reflect.apply(composed, event, [])?.[0] : null;
  return {
    key: typeof key === 'string' ? key : '', keyCode: typeof code === 'number' ? code : 0,
    mod: Boolean(g('metaKey') || g('ctrlKey') || g('altKey')), shiftKey: Boolean(g('shiftKey')), target: first ?? event.target,
  };
};

/** Posts an offline media cache control message to the active service worker when available. */
export const postSw = (type: string, url?: string | null): void => {
  if (url && typeof navigator < 'u') navigator.serviceWorker?.controller?.postMessage?.({ type, url });
};

/** Pushes a user-visible toast notification through the composer reactive store. */
export const pushNotification = (app: Pick<ComposerApp, 'store'>, message: string): void => {
  app.store.dispatch('NOTIFICATION/PUSH', { message });
};

/** Shared telemetry, navigation, and notification helpers for view event binders. */
export const createBinderActions = (app: Pick<ComposerApp, 'store' | 'router' | 'telemetry'>) => {
  return {
    tr: (event: string, data?: object): void => { app.telemetry?.track(event, isRecord(data) ? data : {}); },
    nav: (path: string): void => { app.router.navigate(path); },
    notify: (message: string): void => { pushNotification(app, message); },
  };
};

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

/** Creates a leak-free CustomEvent listener binder with optional post-handler re-rendering. */
export const createEventBinder = (rootContainer: EventTarget, renderView?: () => void): EventBinder => {
  const listeners: Array<[string, EventListener]> = [];

  return {
    on<T = Record<string, unknown>>(eventName: string, handler: (detail: T) => void | Promise<void>, render = false): void {
      const wrapped: EventListener = (ev) => {
        const detail: T = Reflect.get(ev, 'detail');
        const res = handler(detail);
        if (!render || !renderView) return;
        if (res && typeof res.then === 'function') void res.then(renderView);
        else renderView();
      };
      rootContainer.addEventListener(eventName, wrapped);
      listeners.push([eventName, wrapped]);
    },
    unbind(): void {
      for (const [ev, fn] of listeners) rootContainer.removeEventListener(ev, fn);
    },
  };
};

/** Creates the Shadow-DOM-safe keyboard and Smart TV LRUD navigation event handler for the shell. */
export const createShellKeyHandler = ({ app, navEl, devTools, spatialNav, layoutInspectorEl, onSearchShortcut }: ShellKeyHandlerDeps): EventListener => {
  return (event) => {
    if (event.defaultPrevented) return;
    const kb = readKeyTarget(event);
    const origin = isRecord(kb.target) ? kb.target : null;
    const tagName = typeof origin?.['tagName'] === 'string' ? origin['tagName'] : '';
    const isTyping = TYPING_TAGS.has(tagName.toUpperCase()) || Boolean(origin?.['isContentEditable']);

    if (kb.key === 'Escape' && (layoutInspectorEl?.open || navEl?.menuOpen || devTools.isOpen())) {
      event.preventDefault?.();
      if (layoutInspectorEl?.open) layoutInspectorEl.open = false;
      else if (navEl?.menuOpen) navEl.closeMenu();
      else devTools.close();
      return;
    }

    if (isTyping) return;

    if (kb.key === '/' && !kb.mod) {
      event.preventDefault?.();
      if (app.router.getCurrent().path !== '/search') app.router.navigate('/search');
      onSearchShortcut?.();
      return;
    }

    if (kb.key === 'F2' || (kb.shiftKey && kb.key.toLowerCase() === 'd')) {
      event.preventDefault?.();
      if (layoutInspectorEl?.open) layoutInspectorEl.open = false;
      devTools.toggle();
      return;
    }

    const keyInput: KeyEventLike = {
      key: kb.key,
      keyCode: kb.keyCode,
      ...(origin ? { target: { tagName } } : {}),
    };
    const action = app.inputManager.handleKeyEvent(keyInput)?.action;
    if (!action) return;

    const dir = DIR_MAP[action];
    if (dir) {
      event.preventDefault?.();
      spatialNav.move(dir);
    } else if (action === 'back') {
      if (devTools.isOpen()) devTools.close();
      else if (app.router.getCurrent().path !== '/') app.router.navigate('/');
    }
  };
};

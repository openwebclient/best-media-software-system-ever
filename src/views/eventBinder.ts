import type { KeyEventLike, SbcSideNav } from 'shared-browser-client-components';
import type { ComposerApp } from '../types.ts';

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

const DIR_ACTIONS = new Set(['up', 'down', 'left', 'right']);
const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** Pushes a user-visible toast notification through the composer reactive store. */
export function pushNotification(app: Pick<ComposerApp, 'store'>, message: string): void {
  app.store.dispatch('NOTIFICATION/PUSH', { message });
}

/** Creates a leak-free CustomEvent listener binder with optional post-handler re-rendering. */
export function createEventBinder(rootContainer: EventTarget, renderView?: () => void): EventBinder {
  const listeners: Array<[string, EventListener]> = [];

  return {
    on<T = Record<string, unknown>>(eventName: string, handler: (detail: T) => void | Promise<void>, render = false): void {
      const wrapped: EventListener = (ev) => {
        const res = handler((ev as CustomEvent<T>).detail);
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
}

/** Creates the Shadow-DOM-safe keyboard and Smart TV LRUD navigation event handler for the shell. */
export function createShellKeyHandler({ app, navEl, devTools, spatialNav, layoutInspectorEl, onSearchShortcut }: ShellKeyHandlerDeps): EventListener {
  return (event) => {
    const kb = event as KeyboardEvent;
    if (kb.defaultPrevented) return;

    const origin = ((typeof kb.composedPath === 'function' ? kb.composedPath()[0] : null) ?? kb.target) as HTMLElement | null;
    const isTyping = TYPING_TAGS.has((origin?.tagName || '').toUpperCase()) || Boolean(origin?.isContentEditable);

    if (kb.key === '/' && !kb.metaKey && !kb.ctrlKey && !kb.altKey && !isTyping) {
      kb.preventDefault?.();
      if (app.router.getCurrent().path !== '/search') app.router.navigate('/search');
      onSearchShortcut?.();
      return;
    }

    if ((kb.key === 'F2' || (kb.shiftKey && kb.key.toLowerCase() === 'd')) && !isTyping) {
      kb.preventDefault?.();
      if (layoutInspectorEl?.open) layoutInspectorEl.open = false;
      devTools.toggle();
      return;
    }

    if (kb.key === 'Escape' && (layoutInspectorEl?.open || navEl?.menuOpen || devTools.isOpen())) {
      kb.preventDefault?.();
      if (layoutInspectorEl?.open) layoutInspectorEl.open = false;
      else if (navEl?.menuOpen) navEl.closeMenu();
      else devTools.close();
      return;
    }

    if (isTyping) return;

    const action = app.inputManager.handleKeyEvent({ key: kb.key, keyCode: kb.keyCode, target: origin } as KeyEventLike)?.action;
    if (!action) return;

    if (DIR_ACTIONS.has(action)) {
      kb.preventDefault?.();
      spatialNav.move(action as 'up' | 'down' | 'left' | 'right');
    } else if (action === 'back') {
      if (devTools.isOpen()) devTools.close();
      else if (app.router.getCurrent().path !== '/') app.router.navigate('/');
    }
  };
}

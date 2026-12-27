import assert from 'node:assert/strict';

export interface MockShadowButton {
  tagName: string;
  disabled: boolean;
  textContent: string;
  isConnected: boolean;
  focusCalls: number;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  focus(opts?: { preventScroll?: boolean }): void;
}

interface ButtonInit {
  label: string;
  attrs?: Record<string, string>;
}

interface ComponentInit {
  buttons: ButtonInit[];
}

function matchesSelector(button: MockShadowButton, selector: string): boolean {
  if (!selector.startsWith('button')) return false;
  for (const match of selector.matchAll(/\[([^=\]]+)="([^"]*)"\]/g)) {
    if (button.getAttribute(match[1] ?? '') !== match[2]) return false;
  }
  return true;
}

function createButton(init: ButtonInit): MockShadowButton {
  const attrs = new Map<string, string>(Object.entries(init.attrs ?? {}));
  return {
    tagName: 'BUTTON',
    disabled: false,
    textContent: init.label,
    isConnected: true,
    focusCalls: 0,
    getAttribute(name: string) { return attrs.get(name) ?? null; },
    setAttribute(name: string, value: string) { attrs.set(name, String(value)); },
    removeAttribute(name: string) { attrs.delete(name); },
    focus() { this.focusCalls += 1; },
  };
}

/** Creates a CDP-like mock root with open shadow components, focus tracking, and event dispatch. */
export function createFeedbackRoot(components: Record<string, ComponentInit>) {
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  const hosts: Record<string, Record<string, unknown>> = {};
  const buttonsByComponent: Record<string, MockShadowButton[]> = {};
  for (const [tag, init] of Object.entries(components)) {
    const buttons = init.buttons.map(createButton);
    buttonsByComponent[tag] = buttons;
    hosts[tag] = {
      shadowRoot: {
        querySelector(selector: string) { return buttons.find((b) => matchesSelector(b, selector)) ?? null; },
        querySelectorAll(selector: string) { return buttons.filter((b) => matchesSelector(b, selector)); },
      },
    };
  }
  const view = { tagName: 'SECTION', focusCalls: 0, getAttribute: (_n: string) => null, setAttribute() {}, focus() { view.focusCalls += 1; } };

  const root = {
    listeners,
    buttons: buttonsByComponent,
    view,
    queryComponent(tag: string) { return hosts[tag]; },
    querySelector(selector: string) {
      if (selector === '#bmsse-view' || selector === 'main') return view;
      return hosts[selector] ?? null;
    },
    addEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (!fn) return;
      const set = listeners.get(type) ?? new Set<EventListenerOrEventListenerObject>();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (fn) listeners.get(type)?.delete(fn);
    },
    dispatchEvent: () => true,
    async dispatch(type: string, detail: Record<string, unknown> = {}) {
      const ev = new CustomEvent(type, { detail });
      for (const fn of listeners.get(type) ?? []) {
        if (typeof fn === 'function') await fn(ev);
        else await fn.handleEvent(ev);
      }
    },
  };
  return root;
}

export function createDeferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

export function buttonFor(root: ReturnType<typeof createFeedbackRoot>, component: string, index = 0): MockShadowButton {
  const button = root.buttons[component]?.[index];
  assert.ok(button, `Expected mock button for ${component}#${index}`);
  return button;
}

export function firstButton(root: ReturnType<typeof createFeedbackRoot>, component: string): MockShadowButton {
  return buttonFor(root, component);
}

export function assertBusy(button: MockShadowButton, labelFragment: string): void {
  assert.equal(button.disabled, true);
  assert.equal(button.getAttribute('aria-busy'), 'true');
  assert.match(button.textContent, new RegExp(labelFragment));
}

export function assertIdle(button: MockShadowButton, label: string): void {
  assert.equal(button.disabled, false);
  const busy = button.getAttribute('aria-busy');
  assert.ok(busy === null || busy === 'false', `expected idle aria-busy, got ${String(busy)}`);
  assert.equal(button.textContent, label);
}

export async function flushMicrotasks(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

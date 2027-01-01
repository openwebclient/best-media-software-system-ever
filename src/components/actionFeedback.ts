import { isRecord } from '#utils';

/** Locates a native action button inside an active component's open shadow root. */
export interface FeedbackButtonSpec {
  readonly tag: string;
  readonly selector: string;
  readonly matchAttr?: string;
  readonly matchValue?: string;
}

/** Pending DOM feedback handle for a component-shadow button action. */
export interface PendingFeedback {
  restore(): void;
  focus(): void;
}

/** Callback options to run an async action with C1-C6 pending/settled feedback. */
export interface FeedbackActionOptions {
  readonly pending: Set<string>;
  readonly key: string;
  readonly rootContainer: EventTarget;
  readonly target: FeedbackButtonSpec;
  readonly busyLabel: string;
  readonly action: () => Promise<void>;
  readonly onError: (message: string) => void;
  readonly renderView?: () => void;
  readonly focus?: 'control' | 'view' | 'none';
}

interface FeedbackElementLike {
  readonly shadowRoot?: object | null;
  readonly isConnected?: boolean;
  readonly textContent?: string | null;
  readonly innerText?: string;
  disabled?: boolean | string;
  getAttribute?: (name: string) => string | null;
  setAttribute?: (name: string, value: string) => void;
  removeAttribute?: (name: string) => void;
  focus?: (options?: { preventScroll?: boolean }) => void;
  querySelector?: (selector: string) => unknown;
  querySelectorAll?: (selector: string) => ArrayLike<unknown>;
}

interface ControlRef {
  readonly host: FeedbackElementLike;
  readonly button: FeedbackElementLike;
}

const IDLE_LABEL_ATTR = 'data-sbc-idle-label';

const callMethod = (target: object, name: string, ...args: unknown[]): unknown => {
  const fn = Reflect.get(target, name);
  return typeof fn === 'function' ? Reflect.apply(fn, target, args) : null;
};

const getAttr = (el: FeedbackElementLike, name: string): string | null => {
  const value = typeof el.getAttribute === 'function' ? el.getAttribute(name) : Reflect.get(el, name);
  return typeof value === 'string' ? value : null;
};

const setAttr = (el: FeedbackElementLike, name: string, value: string): void => {
  if (typeof el.setAttribute === 'function') el.setAttribute(name, value);
  else Reflect.set(el, name, value);
};

const removeAttr = (el: FeedbackElementLike, name: string): void => {
  if (typeof el.removeAttribute === 'function') el.removeAttribute(name);
  else Reflect.deleteProperty(el, name);
};

const readLabel = (el: FeedbackElementLike): string => {
  const text = el.textContent ?? el.innerText;
  return typeof text === 'string' ? text : '';
};

const queryControl = (rootContainer: EventTarget, spec: FeedbackButtonSpec): ControlRef | null => {
  if (!isRecord(rootContainer)) return null;
  const host = callMethod(rootContainer, 'querySelector', spec.tag);
  const shadow = isRecord(host) ? host['shadowRoot'] : null;
  if (!isRecord(host) || !isRecord(shadow)) return null;

  const { matchAttr, matchValue } = spec;
  if (matchAttr && matchValue !== undefined) {
    const list = callMethod(shadow, 'querySelectorAll', spec.selector);
    if (list && typeof list === 'object') {
      const length = Reflect.get(list, 'length');
      for (let i = 0; typeof length === 'number' && i < length; i += 1) {
        const candidate = Reflect.get(list, i);
        if (isRecord(candidate) && getAttr(candidate, matchAttr) === matchValue) return { host, button: candidate };
      }
    }
  }

  const button = callMethod(shadow, 'querySelector', spec.selector);
  return isRecord(button) ? { host, button } : null;
};

const setBusy = (ref: ControlRef, busy: boolean): void => {
  ref.button.disabled = busy;
  setAttr(ref.button, 'aria-busy', String(busy));
  if (busy || getAttr(ref.host, 'aria-busy') === 'true') setAttr(ref.host, 'aria-busy', String(busy));
  if (busy) setAttr(ref.button, 'disabled', '');
  else removeAttr(ref.button, 'disabled');
};

const markBusy = (ref: ControlRef, busyLabel: string): void => {
  const idle = readLabel(ref.button);
  if (idle && getAttr(ref.button, IDLE_LABEL_ATTR) === null) setAttr(ref.button, IDLE_LABEL_ATTR, idle);
  Reflect.set(ref.button, 'textContent', busyLabel);
  setBusy(ref, true);
};

const clearBusy = (ref: ControlRef): void => {
  const idle = getAttr(ref.button, IDLE_LABEL_ATTR);
  if (idle !== null) { Reflect.set(ref.button, 'textContent', idle); removeAttr(ref.button, IDLE_LABEL_ATTR); }
  setBusy(ref, false);
};

/** Moves focus to the mounted route view host so route navigation never strands focus on `<body>`. */
export const focusViewContainer = (rootContainer: EventTarget): void => {
  if (!isRecord(rootContainer)) return;
  const target = callMethod(rootContainer, 'querySelector', '#openclient-view-host')
    ?? callMethod(rootContainer, 'querySelector', '#bmsse-view')
    ?? callMethod(rootContainer, 'querySelector', 'main');
  if (!isRecord(target)) return;
  if (getAttr(target, 'tabindex') === null) setAttr(target, 'tabindex', '-1');
  callMethod(target, 'focus', { preventScroll: true });
};

/** Reserves an action key synchronously to prevent double-fire while work is pending. */
export const claimPending = (pending: Set<string>, key: string): boolean => {
  if (pending.has(key)) return false;
  pending.add(key);
  return true;
};

/** Returns a concise user-facing message for an unknown thrown value. */
export const errorMessage = (error: unknown): string =>
  (error instanceof Error && error.message) || String(error) || 'unknown error';

/** Enters busy/disabled/label feedback synchronously on the matching shadow button. */
export const beginPendingFeedback = (rootContainer: EventTarget, spec: FeedbackButtonSpec, busyLabel: string): PendingFeedback => {
  const initial = queryControl(rootContainer, spec);
  const dead = (ref: ControlRef | null): ref is null => !ref || ref.button.isConnected === false;
  if (initial) markBusy(initial, busyLabel);
  return {
    restore: () => { if (!dead(initial)) clearBusy(initial); },
    focus: () => {
      const cur = queryControl(rootContainer, spec) ?? initial;
      if (dead(cur)) focusViewContainer(rootContainer);
      else callMethod(cur.button, 'focus', { preventScroll: true });
    },
  };
};

/** Runs an async action with immediate busy feedback, double-fire guard, settled render, and focus retention. */
export const runFeedbackAction = async (opts: FeedbackActionOptions): Promise<void> => {
  if (!claimPending(opts.pending, opts.key)) return;
  const feedback = beginPendingFeedback(opts.rootContainer, opts.target, opts.busyLabel);
  try {
    await opts.action();
  } catch (error: unknown) {
    opts.onError(errorMessage(error));
  } finally {
    opts.pending.delete(opts.key);
    feedback.restore();
    opts.renderView?.();
    const focus = opts.focus ?? 'control';
    if (focus === 'view') focusViewContainer(opts.rootContainer);
    else if (focus === 'control') feedback.focus();
  }
};

/** Binds shared pending-set, container, and re-render state into a concise action runner. */
export const createFeedbackRunner = (
  pending: Set<string>,
  rootContainer: EventTarget,
  renderView: () => void,
) => (
  key: string,
  target: FeedbackButtonSpec,
  busyLabel: string,
  action: () => Promise<void>,
  onError: (message: string) => void,
): Promise<void> => runFeedbackAction({ pending, key, rootContainer, target, busyLabel, action, onError, renderView, focus: 'control' });

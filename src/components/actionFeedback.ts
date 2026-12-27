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

interface ControlRef {
  readonly host: Record<string, unknown>;
  readonly button: Record<string, unknown>;
}

const IDLE_LABEL_ATTR = 'data-sbc-idle-label';

function callMethod(target: Record<string, unknown>, name: string, ...args: unknown[]): unknown {
  const fn = target[name];
  return typeof fn === 'function' ? Reflect.apply(fn, target, args) : null;
}

function getAttr(el: Record<string, unknown>, name: string): string | null {
  const fn = el['getAttribute'];
  if (typeof fn === 'function') {
    const value: unknown = Reflect.apply(fn, el, [name]);
    return typeof value === 'string' ? value : null;
  }
  const direct = el[name];
  return typeof direct === 'string' ? direct : null;
}

function setAttr(el: Record<string, unknown>, name: string, value: string): void {
  const fn = el['setAttribute'];
  if (typeof fn === 'function') Reflect.apply(fn, el, [name, value]);
  else Reflect.set(el, name, value);
}

function removeAttr(el: Record<string, unknown>, name: string): void {
  const fn = el['removeAttribute'];
  if (typeof fn === 'function') Reflect.apply(fn, el, [name]);
  else Reflect.deleteProperty(el, name);
}

function readLabel(el: Record<string, unknown>): string {
  const text = el['textContent'];
  if (typeof text === 'string') return text;
  const inner = el['innerText'];
  return typeof inner === 'string' ? inner : '';
}

function focusControl(control: Record<string, unknown>): void {
  const fn = control['focus'];
  if (typeof fn === 'function') Reflect.apply(fn, control, [{ preventScroll: true }]);
}

function queryControl(rootContainer: EventTarget, spec: FeedbackButtonSpec): ControlRef | null {
  if (!isRecord(rootContainer)) return null;
  const host = callMethod(rootContainer, 'querySelector', spec.tag);
  if (!isRecord(host)) return null;
  const shadow = host['shadowRoot'];
  if (!isRecord(shadow)) return null;

  let button: unknown = null;
  if (spec.matchAttr && spec.matchValue !== undefined) {
    const list = callMethod(shadow, 'querySelectorAll', spec.selector);
    if (list && typeof list === 'object') {
      const length = Reflect.get(list, 'length');
      if (typeof length === 'number') {
        for (let i = 0; i < length; i += 1) {
          const candidate = Reflect.get(list, i);
          if (isRecord(candidate) && getAttr(candidate, spec.matchAttr) === spec.matchValue) {
            button = candidate;
            break;
          }
        }
      }
    }
    if (!isRecord(button)) button = callMethod(shadow, 'querySelector', spec.selector);
  } else {
    button = callMethod(shadow, 'querySelector', spec.selector);
  }
  return isRecord(button) ? { host, button } : null;
}

function markBusy(ref: ControlRef, busyLabel: string): void {
  const idle = readLabel(ref.button);
  if (idle && getAttr(ref.button, IDLE_LABEL_ATTR) === null) setAttr(ref.button, IDLE_LABEL_ATTR, idle);

  Reflect.set(ref.button, 'textContent', busyLabel);
  setAttr(ref.button, 'aria-busy', 'true');
  setAttr(ref.host, 'aria-busy', 'true');

  Reflect.set(ref.button, 'disabled', true);
  setAttr(ref.button, 'disabled', '');
}

function clearBusy(ref: ControlRef): void {
  const idle = getAttr(ref.button, IDLE_LABEL_ATTR);
  if (idle !== null) {
    Reflect.set(ref.button, 'textContent', idle);
    removeAttr(ref.button, IDLE_LABEL_ATTR);
  }
  Reflect.set(ref.button, 'disabled', false);
  removeAttr(ref.button, 'disabled');
  setAttr(ref.button, 'aria-busy', 'false');
  if (getAttr(ref.host, 'aria-busy') === 'true') setAttr(ref.host, 'aria-busy', 'false');
}

/** Moves focus to the mounted route view host so route navigation never strands focus on `<body>`. */
export function focusViewContainer(rootContainer: EventTarget): void {
  if (!isRecord(rootContainer)) return;
  let target = callMethod(rootContainer, 'querySelector', '#bmsse-view');
  if (!isRecord(target)) target = callMethod(rootContainer, 'querySelector', 'main');
  if (!isRecord(target)) return;
  if (getAttr(target, 'tabindex') === null) setAttr(target, 'tabindex', '-1');
  focusControl(target);
}

/** Reserves an action key synchronously to prevent double-fire while work is pending. */
export function claimPending(pending: Set<string>, key: string): boolean {
  if (pending.has(key)) return false;
  pending.add(key);
  return true;
}

/** Returns a concise user-facing message for an unknown thrown value. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  const text = String(error);
  return text || 'unknown error';
}

/** Enters busy/disabled/label feedback synchronously on the matching shadow button. */
export function beginPendingFeedback(rootContainer: EventTarget, spec: FeedbackButtonSpec, busyLabel: string): PendingFeedback {
  const initial = queryControl(rootContainer, spec);
  if (initial) markBusy(initial, busyLabel);
  return {
    restore(): void {
      if (!initial || initial.button['isConnected'] === false) return;
      clearBusy(initial);
    },
    focus(): void {
      const current = queryControl(rootContainer, spec) ?? initial;
      if (!current) {
        focusViewContainer(rootContainer);
        return;
      }
      if (current.button['isConnected'] === false) {
        focusViewContainer(rootContainer);
        return;
      }
      focusControl(current.button);
    },
  };
}

/** Runs an async action with immediate busy feedback, double-fire guard, settled render, and focus retention. */
export async function runFeedbackAction(opts: FeedbackActionOptions): Promise<void> {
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
}

/** Default time in milliseconds before a media-composer toast auto-dismisses. */
export const DEFAULT_NOTIFICATION_AUTO_DISMISS_MS = 5000;

/** Resolves a configured auto-dismiss timeout, falling back to the constant default (0 disables). */
export function resolveNotificationAutoDismissMs(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() ? Number(raw) : NaN;
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : DEFAULT_NOTIFICATION_AUTO_DISMISS_MS;
}

/** Options for creating the notification auto-dismiss timer controller. */
export interface NotificationAutoDismissOptions {
  readonly timeoutMs?: number;
  readonly dispatch: (id: string) => void;
}

/** Timer controller synchronized with rendered notifications and torn down on unmount. */
export interface NotificationAutoDismissController {
  sync(notifications: ReadonlyArray<{ id?: unknown }> | null | undefined): void;
  destroy(): void;
}

/** Tracks one timer per visible notification id and dispatches NOTIFICATION/DISMISS when it expires. */
export function createNotificationAutoDismiss(options: NotificationAutoDismissOptions): NotificationAutoDismissController {
  const timeoutMs = resolveNotificationAutoDismissMs(options.timeoutMs);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  function clear(id: string): void {
    const timer = timers.get(id);
    if (timer === undefined) return;
    clearTimeout(timer);
    timers.delete(id);
  }

  function sync(notifications: ReadonlyArray<{ id?: unknown }> | null | undefined): void {
    const active = new Set<string>();

    for (const item of notifications ?? []) {
      if (typeof item.id === 'string' && item.id) active.add(item.id);
    }

    for (const id of Array.from(timers.keys())) {
      if (!active.has(id)) clear(id);
    }
    if (timeoutMs <= 0) return;

    for (const id of active) {
      if (timers.has(id)) continue;
      timers.set(id, setTimeout(() => {
        timers.delete(id);
        options.dispatch(id);
      }, timeoutMs));
    }
  }

  function destroy(): void {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
  }

  return { sync, destroy };
}

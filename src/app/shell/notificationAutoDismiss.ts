/** Default time in milliseconds before a media-composer toast auto-dismisses. */
export const DEFAULT_NOTIFICATION_AUTO_DISMISS_MS = 5000;

/** Resolves a configured auto-dismiss timeout, falling back to the constant default (0 disables). */
export function resolveNotificationAutoDismissMs(raw: unknown): number {
  const n = Number(raw);
  return raw !== null && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : DEFAULT_NOTIFICATION_AUTO_DISMISS_MS;
}

/** Options for creating the notification auto-dismiss timer controller. */
export interface NotificationAutoDismissOptions {
  readonly ms?: number;
  readonly dismiss: (id: string) => void;
}

/** Timer controller synchronized with rendered notifications and torn down on unmount. */
export interface NotificationAutoDismissController {
  sync(notifications: ReadonlyArray<{ id?: unknown }> | null | undefined): void;
  destroy(): void;
}

/** Tracks one timer per visible notification id and dispatches NOTIFICATION/DISMISS when it expires. */
export function createNotificationAutoDismiss(options: NotificationAutoDismissOptions): NotificationAutoDismissController {
  const timeoutMs = resolveNotificationAutoDismissMs(options.ms);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  function sync(notifications: ReadonlyArray<{ id?: unknown }> | null | undefined): void {
    const active = new Set<string>();

    for (const item of notifications ?? []) {
      if (typeof item.id === 'string' && item.id) active.add(item.id);
    }

    for (const [id, timer] of timers) {
      if (!active.has(id)) { clearTimeout(timer); timers.delete(id); }
    }
    if (timeoutMs <= 0) return;

    for (const id of active) {
      if (timers.has(id)) continue;
      timers.set(id, setTimeout(() => {
        timers.delete(id);
        options.dismiss(id);
      }, timeoutMs));
    }
  }

  function destroy(): void {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
  }

  return { sync, destroy };
}

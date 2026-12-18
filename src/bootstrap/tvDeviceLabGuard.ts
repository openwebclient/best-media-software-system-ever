import type {
  AppVisibilityLifecycleHandle, AppVisibilityLifecycleOptions, RegisterTizenHardwareKeysOptions,
  TizenHardwareKeysHandle, TizenKeyRegistrationMode, TvBackActionResult,
  TvExitConfirmationGuard, TvExitConfirmationGuardOptions, TvExitDispatchTarget, TvRuntimeGlobalLike,
} from './tvDeviceLabTypes.ts';

export type * from './tvDeviceLabTypes.ts';

/** Standard Samsung Tizen Seller Office hardware media keys required for playback certification. */
export const DEFAULT_TIZEN_MEDIA_KEYS: readonly string[] = Object.freeze([
  'MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaStop', 'MediaRewind', 'MediaFastForward',
]);

/** Canonical OEM remote Back key codes for Samsung Tizen (`10009`) and LG webOS (`461`). */
export const TV_BACK_KEY_CODES = Object.freeze({ tizen: 10009, webos: 461 });

const runGuarded = (action: () => void, onError?: (err: unknown, key?: string) => void, key?: string): boolean => {
  try { action(); return true; } catch (error: unknown) { onError?.(error, key); return false; }
};
const normalizeRoute = (route: string): string => { const t = route.trim(); return !t || t === '/' ? '/' : (t.replace(/\/+$/, '') || '/'); };

/** Registers Samsung Tizen hardware media keys with batch-or-single fallback and idempotent `unregister()`. */
export function registerTizenHardwareKeys(options: RegisterTizenHardwareKeysOptions = {}): TizenHardwareKeysHandle {
  const tvInput = (options.runtimeGlobal ?? (globalThis as TvRuntimeGlobalLike))?.tizen?.tvinputdevice;
  const targetKeys = [...new Set((options.keys ?? DEFAULT_TIZEN_MEDIA_KEYS).filter(Boolean))];
  if (!tvInput || targetKeys.length === 0) return Object.freeze({ mode: 'noop', registeredKeys: Object.freeze([]), unregister: () => {} });

  let mode: TizenKeyRegistrationMode = 'noop';
  const registered: string[] = [];
  if (typeof tvInput.registerKeyBatch === 'function') {
    if (runGuarded(() => tvInput.registerKeyBatch?.([...targetKeys]), options.onError)) { mode = 'batch'; registered.push(...targetKeys); }
  } else if (typeof tvInput.registerKey === 'function') {
    mode = 'single';
    for (const k of targetKeys) if (runGuarded(() => tvInput.registerKey?.(k), options.onError, k)) registered.push(k);
  }

  let unregistered = false;
  return Object.freeze({
    mode, registeredKeys: Object.freeze([...registered]),
    unregister: () => {
      if (unregistered || registered.length === 0) return;
      unregistered = true;
      const batchOk = typeof tvInput.unregisterKeyBatch === 'function' && runGuarded(() => tvInput.unregisterKeyBatch?.([...registered]), options.onError);
      if (batchOk || typeof tvInput.unregisterKey !== 'function') return;
      for (const k of registered) runGuarded(() => tvInput.unregisterKey?.(k), options.onError, k);
    },
  });
}

/** Enforces Samsung Tizen (`10009`) and LG webOS (`461`) root-back exit confirmation before quitting. */
export function createTvExitConfirmationGuard(options: TvExitConfirmationGuardOptions = {}): TvExitConfirmationGuard {
  const rootRoute = normalizeRoute(options.rootRoute ?? '/');
  const runtime = options.runtimeGlobal ?? (globalThis as TvRuntimeGlobalLike);
  let exitDialogOpen = false;

  const cancelExit = (): void => { if (!exitDialogOpen) return; exitDialogOpen = false; options.onRestoreFocus?.(); };
  const handleBack = (currentRoute: string, hasOpenModal = false): TvBackActionResult => {
    if (hasOpenModal) return Object.freeze({ action: 'close-modal', exitDialogOpen });
    if (normalizeRoute(currentRoute) !== rootRoute) return Object.freeze({ action: 'navigate-back', exitDialogOpen });
    if (exitDialogOpen) { cancelExit(); return Object.freeze({ action: 'cancel-exit-dialog', exitDialogOpen: false }); }
    exitDialogOpen = true;
    return Object.freeze({ action: 'open-exit-dialog', exitDialogOpen: true });
  };
  const confirmExit = (): TvExitDispatchTarget => {
    exitDialogOpen = false;
    if (typeof options.exitApp === 'function') { options.exitApp(); return 'custom'; }
    const tizenApp = runtime?.tizen?.application?.getCurrentApplication?.();
    if (typeof tizenApp?.exit === 'function') { tizenApp.exit(); return 'tizen'; }
    if (typeof runtime?.webOS?.platformBack === 'function') { runtime.webOS.platformBack(); return 'webos'; }
    return 'none';
  };

  return Object.freeze({ handleBack, confirmExit, cancelExit, isExitDialogOpen: () => exitDialogOpen });
}

/** Binds W3C `visibilitychange` and `pagehide` to deduplicate media suspend/resume with idempotent `destroy()`. */
export function bindAppVisibilityLifecycle(options: AppVisibilityLifecycleOptions): AppVisibilityLifecycleHandle {
  const doc = 'documentTarget' in options ? (options.documentTarget ?? null) : (typeof document !== 'undefined' ? document : null);
  const win = 'windowTarget' in options ? (options.windowTarget ?? null) : (typeof window !== 'undefined' ? window : null);
  let suspended = Boolean(doc && (doc.visibilityState === 'hidden' || doc.hidden === true)), destroyed = false;

  const triggerSuspend = (): void => { if (destroyed || suspended) return; suspended = true; options.onSuspend(); };
  const onVis = (): void => {
    if (doc?.visibilityState === 'hidden' || doc?.hidden === true) { triggerSuspend(); return; }
    if (destroyed || !suspended) return;
    suspended = false; options.onResume();
  };

  doc?.addEventListener('visibilitychange', onVis); win?.addEventListener('pagehide', triggerSuspend);
  return Object.freeze({
    destroy: () => { if (destroyed) return; destroyed = true; doc?.removeEventListener('visibilitychange', onVis); win?.removeEventListener('pagehide', triggerSuspend); },
    isSuspended: () => suspended,
  });
}

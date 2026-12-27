import { isRecord } from '#utils';
import type {
  AppVisibilityLifecycleHandle, AppVisibilityLifecycleOptions, RegisterTizenHardwareKeysOptions,
  TizenHardwareKeysHandle, TizenKeyRegistrationMode, TvBackAction, TvBackActionResult,
  TvExitConfirmationGuard, TvExitConfirmationGuardOptions, TvExitDispatchTarget, TvRuntimeGlobalLike,
} from './types/index.ts';

export type * from './types/index.ts';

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

function resolveTvRuntimeGlobal(override?: TvRuntimeGlobalLike): TvRuntimeGlobalLike | null {
  if (override) return override;
  const g: unknown = globalThis;
  if (!isRecord(g)) return null;

  const tizen: unknown = g['tizen'], webOS: unknown = g['webOS'];
  const back: unknown = isRecord(webOS) ? webOS['platformBack'] : null;
  const tizenObj = tizen && typeof tizen === 'object'
    ? { tvinputdevice: Reflect.get(tizen, 'tvinputdevice'), application: Reflect.get(tizen, 'application') }
    : undefined;
  return {
    ...(tizenObj ? { tizen: tizenObj } : {}),
    ...(typeof back === 'function' ? { webOS: { platformBack: () => { Reflect.apply(back, webOS, []); } } } : {}),
  };
}

/** Registers Samsung Tizen hardware media keys with batch-or-single fallback and idempotent `unregister()`. */
export function registerTizenHardwareKeys(options: RegisterTizenHardwareKeysOptions = {}): TizenHardwareKeysHandle {
  const tvInput = resolveTvRuntimeGlobal(options.runtimeGlobal)?.tizen?.tvinputdevice;
  const targetKeys = [...new Set((options.keys ?? DEFAULT_TIZEN_MEDIA_KEYS).filter(Boolean))];
  if (!tvInput || targetKeys.length === 0) return { mode: 'noop', registeredKeys: [], unregister: () => {} };

  let mode: TizenKeyRegistrationMode = 'noop';
  const registered: string[] = [];

  const applyKeys = (batchFn: ((k: string[]) => void) | undefined, singleFn: ((k: string) => void) | undefined, keys: string[], track = false): TizenKeyRegistrationMode => {
    if (typeof batchFn === 'function' && runGuarded(() => batchFn([...keys]), options.onError)) {
      if (track) registered.push(...keys);
      return 'batch';
    }

    if (typeof singleFn === 'function') {
      for (const k of keys) if (runGuarded(() => singleFn(k), options.onError, k) && track) registered.push(k);
      return 'single';
    }
    return 'noop';
  };
  mode = applyKeys(tvInput.registerKeyBatch, tvInput.registerKey, targetKeys, true);

  let unregistered = false;
  return {
    mode, registeredKeys: [...registered],
    unregister: () => {
      if (unregistered || registered.length === 0) return;
      unregistered = true;
      applyKeys(tvInput.unregisterKeyBatch, tvInput.unregisterKey, registered);
    },
  };
}

/** Enforces Samsung Tizen (`10009`) and LG webOS (`461`) root-back exit confirmation before quitting. */
export function createTvExitConfirmationGuard(options: TvExitConfirmationGuardOptions = {}): TvExitConfirmationGuard {
  const rootRoute = normalizeRoute(options.rootRoute ?? '/'), runtime = resolveTvRuntimeGlobal(options.runtimeGlobal);
  let exitDialogOpen = false;
  const res = (action: TvBackAction, open = exitDialogOpen): TvBackActionResult => ({ action, exitDialogOpen: open });

  const cancelExit = (): void => { if (!exitDialogOpen) return; exitDialogOpen = false; options.onRestoreFocus?.(); };
  const handleBack = (currentRoute: string, hasOpenModal = false): TvBackActionResult => {
    if (hasOpenModal) return res('close-modal');
    if (normalizeRoute(currentRoute) !== rootRoute) return res('navigate-back');
    if (exitDialogOpen) { cancelExit(); return res('cancel-exit-dialog', false); }
    exitDialogOpen = true;
    return res('open-exit-dialog', true);
  };
  const confirmExit = (): TvExitDispatchTarget => {
    exitDialogOpen = false;
    if (typeof options.exitApp === 'function') { options.exitApp(); return 'custom'; }
    const tizenApp = runtime?.tizen?.application?.getCurrentApplication?.();
    if (typeof tizenApp?.exit === 'function') { tizenApp.exit(); return 'tizen'; }
    if (typeof runtime?.webOS?.platformBack === 'function') { runtime.webOS.platformBack(); return 'webos'; }
    return 'none';
  };

  return { handleBack, confirmExit, cancelExit, isExitDialogOpen: () => exitDialogOpen };
}

/** Binds W3C `visibilitychange` and `pagehide` to deduplicate media suspend/resume with idempotent `destroy()`. */
export function bindAppVisibilityLifecycle(options: AppVisibilityLifecycleOptions): AppVisibilityLifecycleHandle {
  const doc = options.documentTarget !== undefined ? options.documentTarget : (typeof document !== 'undefined' ? document : null);
  const win = options.windowTarget !== undefined ? options.windowTarget : (typeof window !== 'undefined' ? window : null);
  const isHidden = (): boolean => Boolean(doc && (doc.visibilityState === 'hidden' || doc.hidden === true));
  let suspended = isHidden(), destroyed = false;

  const triggerSuspend = (): void => { if (destroyed || suspended) return; suspended = true; options.onSuspend(); };
  const onVis = (): void => {
    if (isHidden()) { triggerSuspend(); return; }
    if (destroyed || !suspended) return;
    suspended = false; options.onResume();
  };

  doc?.addEventListener('visibilitychange', onVis); win?.addEventListener('pagehide', triggerSuspend);
  return {
    destroy: () => { if (destroyed) return; destroyed = true; doc?.removeEventListener('visibilitychange', onVis); win?.removeEventListener('pagehide', triggerSuspend); },
    isSuspended: () => suspended,
  };
}

import {
  TV_BACK_KEY_CODES,
  bindAppVisibilityLifecycle,
  createTvExitConfirmationGuard as createSharedTvExitConfirmationGuard,
  type TvRuntimeGlobalLike as SharedTvRuntimeGlobalLike,
} from '@openwebclient/app-kit/shell';
import { DEFAULT_TIZEN_MEDIA_KEYS } from '@openwebclient/platform';
import { isRecord } from '#utils';
import type {
  RegisterTizenHardwareKeysOptions,
  TizenHardwareKeysHandle, TizenKeyRegistrationMode, TizenTvInputDeviceLike, TvExitConfirmationGuard,
  TvExitConfirmationGuardOptions, TvRuntimeGlobalLike,
} from './types/index.ts';

export { DEFAULT_TIZEN_MEDIA_KEYS, TV_BACK_KEY_CODES, bindAppVisibilityLifecycle };
export type {
  TizenTvInputDeviceLike, TizenApplicationHandleLike, TizenNamespaceLike, WebOsNamespaceLike,
  TvRuntimeGlobalLike, RegisterTizenHardwareKeysOptions, TizenKeyRegistrationMode,
  TizenHardwareKeysHandle, TvBackAction, TvBackActionResult, TvExitDispatchTarget,
  TvExitConfirmationGuardOptions, TvExitConfirmationGuard, VisibilityDocumentLike,
  VisibilityWindowLike, AppVisibilityLifecycleOptions, AppVisibilityLifecycleHandle
} from './types/tvDeviceLab.ts';

const runGuarded = (action: () => void, onError?: (err: unknown, key?: string) => void, key?: string): boolean => {
  try { action(); return true; } catch (error: unknown) { onError?.(error, key); return false; }
};

const wrapMethod = <A extends unknown[]>(target: Record<string, unknown>, key: string): ((...args: A) => void) | undefined => {
  const fn = target[key];
  return typeof fn === 'function' ? (...args: A) => { Reflect.apply(fn, target, args); } : undefined;
};

const resolveTizenTvInputDevice = (override?: TvRuntimeGlobalLike): TizenTvInputDeviceLike | undefined => {
  if (override) return override.tizen?.tvinputdevice;
  const g: unknown = globalThis;
  if (!isRecord(g)) return undefined;

  const tizen: unknown = g['tizen'];
  const tvinputdevice = isRecord(tizen) ? tizen['tvinputdevice'] : undefined;
  if (!isRecord(tvinputdevice)) return undefined;

  const registerKey = wrapMethod<[string]>(tvinputdevice, 'registerKey');
  const unregisterKey = wrapMethod<[string]>(tvinputdevice, 'unregisterKey');

  const registerKeyBatch = wrapMethod<[string[]]>(tvinputdevice, 'registerKeyBatch');
  const unregisterKeyBatch = wrapMethod<[string[]]>(tvinputdevice, 'unregisterKeyBatch');

  return {
    ...(registerKey ? { registerKey } : {}),
    ...(unregisterKey ? { unregisterKey } : {}),
    ...(registerKeyBatch ? { registerKeyBatch } : {}),
    ...(unregisterKeyBatch ? { unregisterKeyBatch } : {}),
  };
};

const adaptTvRuntimeGlobal = (runtimeGlobal?: TvRuntimeGlobalLike): SharedTvRuntimeGlobalLike | undefined => {
  if (!runtimeGlobal) return undefined;

  const getCurrentApp = runtimeGlobal.tizen?.application?.getCurrentApplication;
  const platformBack = runtimeGlobal.webOS?.platformBack;

  return {
    ...(getCurrentApp ? { tizen: { application: { getCurrentApplication: () => getCurrentApp() ?? undefined } } } : {}),
    ...(platformBack ? { webOS: { platformBack } } : {}),
  };
};

/** Registers Samsung Tizen hardware media keys with batch-or-single fallback and idempotent `unregister()`. */
export const registerTizenHardwareKeys = (options: RegisterTizenHardwareKeysOptions = {}): TizenHardwareKeysHandle => {
  const tvInput = resolveTizenTvInputDevice(options.runtimeGlobal);
  const targetKeys = [...new Set((options.keys ?? DEFAULT_TIZEN_MEDIA_KEYS).filter(Boolean))];
  if (!tvInput || targetKeys.length === 0) return { mode: 'noop', registeredKeys: [], unregister: () => {} };

  const registered: string[] = [];
  const applyKeys = (
    batchFn: ((k: string[]) => void) | undefined,
    singleFn: ((k: string) => void) | undefined,
    keys: string[],
    track = false,
  ): TizenKeyRegistrationMode => {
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
  const mode = applyKeys(tvInput.registerKeyBatch, tvInput.registerKey, targetKeys, true);

  let unregistered = false;
  return {
    mode,
    registeredKeys: [...registered],
    unregister: () => {
      if (unregistered || registered.length === 0) return;
      unregistered = true;
      applyKeys(tvInput.unregisterKeyBatch, tvInput.unregisterKey, registered);
    },
  };
};

/** Enforces Samsung Tizen (`10009`) and LG webOS (`461`) root-back exit confirmation before quitting. */
export const createTvExitConfirmationGuard = (options: TvExitConfirmationGuardOptions = {}): TvExitConfirmationGuard => {
  const runtimeGlobal = adaptTvRuntimeGlobal(options.runtimeGlobal);
  return createSharedTvExitConfirmationGuard({
    ...(options.rootRoute !== undefined ? { rootRoute: options.rootRoute } : {}),
    ...(options.exitApp !== undefined ? { exitApp: options.exitApp } : {}),
    ...(options.onRestoreFocus !== undefined ? { onRestoreFocus: options.onRestoreFocus } : {}),
    ...(runtimeGlobal !== undefined ? { runtimeGlobal } : {}),
  });
};


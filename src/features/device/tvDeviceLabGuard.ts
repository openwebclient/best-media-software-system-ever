import {
  TV_BACK_KEY_CODES,
  bindAppVisibilityLifecycle,
  createTvExitConfirmationGuard as createSharedTvExitConfirmationGuard,
} from '@openwebclient/app-kit/shell';
import { DEFAULT_TIZEN_MEDIA_KEYS } from '@openwebclient/device-profiles/oem-hooks';
import { isRecord } from '#utils';
import {
  TIZEN_INPUT_METHOD, TIZEN_KEY_MODE, TV_BACK_ACTION, TV_EXIT_TARGET,
  isTizenInputMethod, isTizenKeyRegistrationMode, isTvBackAction, isTvExitDispatchTarget,
  type RegisterTizenHardwareKeysOptions, type TizenHardwareKeysHandle,
  type TizenKeyRegistrationMode, type TizenTvInputDeviceLike, type TvExitConfirmationGuard,
  type TvExitConfirmationGuardOptions, type TvRuntimeGlobalLike,
} from './types/tvDeviceLab.ts';

export {
  DEFAULT_TIZEN_MEDIA_KEYS, TV_BACK_KEY_CODES, bindAppVisibilityLifecycle,
  TIZEN_INPUT_METHOD, TIZEN_KEY_MODE, TV_BACK_ACTION, TV_EXIT_TARGET,
  isTizenInputMethod, isTizenKeyRegistrationMode, isTvBackAction, isTvExitDispatchTarget,
};
export type {
  TizenTvInputDeviceLike, TizenApplicationHandleLike, TizenNamespaceLike, WebOsNamespaceLike,
  TvRuntimeGlobalLike, RegisterTizenHardwareKeysOptions, TizenInputMethod, TizenKeyRegistrationMode,
  TizenHardwareKeysHandle, TvBackAction, TvBackActionResult, TvExitDispatchTarget,
  TvExitConfirmationGuardOptions, TvExitConfirmationGuard, VisibilityDocumentLike,
  VisibilityWindowLike, AppVisibilityLifecycleOptions, AppVisibilityLifecycleHandle
} from './types/tvDeviceLab.ts';

const resolveTizenTvInputDevice = (override?: TvRuntimeGlobalLike): TizenTvInputDeviceLike | undefined => {
  if (override) return override.tizen?.tvinputdevice;
  const g: unknown = globalThis, tizen = isRecord(g) ? g['tizen'] : undefined, tv = isRecord(tizen) ? tizen['tvinputdevice'] : undefined;
  if (!isRecord(tv)) return undefined;
  const out: Record<string, (...args: never[]) => void> = {};
  for (const k of Object.values(TIZEN_INPUT_METHOD)) {
    const fn = tv[k];
    if (typeof fn === 'function') out[k] = (...a: never[]) => { Reflect.apply(fn, tv, a); };
  }
  return out;
};

/** Registers Samsung Tizen hardware media keys with batch-or-single fallback and idempotent `unregister()`. */
export const registerTizenHardwareKeys = (options: RegisterTizenHardwareKeysOptions = {}): TizenHardwareKeysHandle => {
  const tvInput = resolveTizenTvInputDevice(options.runtimeGlobal);
  const targetKeys = [...new Set((options.keys ?? DEFAULT_TIZEN_MEDIA_KEYS).filter(Boolean))];
  if (!tvInput || !targetKeys.length) return { mode: TIZEN_KEY_MODE.NOOP, registeredKeys: [], unregister: () => {} };

  const registered: string[] = [];
  const guard = (fn: () => void, key?: string): boolean => {
    try { fn(); return true; } catch (err: unknown) { options.onError?.(err, key); return false; }
  };

  const applyKeys = (
    batchFn: ((k: string[]) => void) | undefined,
    singleFn: ((k: string) => void) | undefined,
    keys: string[],
    track?: boolean,
  ): TizenKeyRegistrationMode => {
    if (batchFn && guard(() => batchFn([...keys]))) {
      if (track) registered.push(...keys);
      return TIZEN_KEY_MODE.BATCH;
    }
    if (!singleFn) return TIZEN_KEY_MODE.NOOP;
    for (const k of keys) if (guard(() => singleFn(k), k) && track) registered.push(k);
    return TIZEN_KEY_MODE.SINGLE;
  };
  const mode = applyKeys(tvInput.registerKeyBatch, tvInput.registerKey, targetKeys, true);

  let unregistered = false;
  return {
    mode,
    registeredKeys: [...registered],
    unregister: () => {
      if (unregistered || !registered.length) return;
      unregistered = true;
      applyKeys(tvInput.unregisterKeyBatch, tvInput.unregisterKey, registered);
    },
  };
};

/** Enforces Samsung Tizen (`10009`) and LG webOS (`461`) root-back exit confirmation before quitting. */
export const createTvExitConfirmationGuard = (options: TvExitConfirmationGuardOptions = {}): TvExitConfirmationGuard => {
  const { runtimeGlobal: rg, ...rest } = options;
  const getApp = rg?.tizen?.application?.getCurrentApplication;
  const platformBack = rg?.webOS?.platformBack;
  return createSharedTvExitConfirmationGuard(rg ? {
    ...rest,
    runtimeGlobal: {
      ...(getApp ? { tizen: { application: { getCurrentApplication: () => getApp() ?? undefined } } } : {}),
      ...(platformBack ? { webOS: { platformBack } } : {}),
    },
  } : rest);
};


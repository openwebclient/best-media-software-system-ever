/** Minimal Samsung Tizen `tvinputdevice` contract used for hardware media key registration. */
export interface TizenTvInputDeviceLike {
  readonly registerKey?: (keyName: string) => void;
  readonly unregisterKey?: (keyName: string) => void;
  readonly registerKeyBatch?: (keyNames: string[]) => void;
  readonly unregisterKeyBatch?: (keyNames: string[]) => void;
}

/** Minimal Samsung Tizen application handle supporting clean process exit. */
export interface TizenApplicationHandleLike {
  readonly exit?: () => void;
}

/** Minimal Samsung Tizen global namespace subset injected for device-lab safe execution. */
export interface TizenNamespaceLike {
  readonly tvinputdevice?: TizenTvInputDeviceLike;
  readonly application?: {
    readonly getCurrentApplication?: () => TizenApplicationHandleLike | null | undefined;
  };
}

/** Minimal LG webOS global namespace subset supporting `platformBack()` exit delegation. */
export interface WebOsNamespaceLike {
  readonly platformBack?: () => void;
}

/** Injectable Smart TV runtime global surface avoiding direct vendor global coupling. */
export interface TvRuntimeGlobalLike {
  readonly tizen?: TizenNamespaceLike;
  readonly webOS?: WebOsNamespaceLike;
}

/** Configuration options for Samsung Tizen hardware media key registration. */
export interface RegisterTizenHardwareKeysOptions {
  readonly runtimeGlobal?: TvRuntimeGlobalLike;
  readonly keys?: readonly string[];
  readonly onError?: (error: unknown, key?: string) => void;
}

/** Canonical Samsung Tizen `tvinputdevice` key registration method names. */
export const TIZEN_INPUT_METHOD = /*#__PURE__*/ Object.freeze({
  REGISTER_KEY: 'registerKey', UNREGISTER_KEY: 'unregisterKey',
  REGISTER_KEY_BATCH: 'registerKeyBatch', UNREGISTER_KEY_BATCH: 'unregisterKeyBatch',
} as const);
export type TizenInputMethod = (typeof TIZEN_INPUT_METHOD)[keyof typeof TIZEN_INPUT_METHOD];

/** Canonical registration modes reported by `registerTizenHardwareKeys`. */
export const TIZEN_KEY_MODE = /*#__PURE__*/ Object.freeze({ BATCH: 'batch', SINGLE: 'single', NOOP: 'noop' } as const);
export type TizenKeyRegistrationMode = (typeof TIZEN_KEY_MODE)[keyof typeof TIZEN_KEY_MODE];

/** Canonical deterministic actions emitted by `createTvExitConfirmationGuard().handleBack()`. */
export const TV_BACK_ACTION = /*#__PURE__*/ Object.freeze({
  CLOSE_MODAL: 'close-modal', NAVIGATE_BACK: 'navigate-back',
  OPEN_EXIT_DIALOG: 'open-exit-dialog', CANCEL_EXIT_DIALOG: 'cancel-exit-dialog',
} as const);
export type TvBackAction = (typeof TV_BACK_ACTION)[keyof typeof TV_BACK_ACTION];

/** Canonical exit dispatch targets invoked by `confirmExit()`. */
export const TV_EXIT_TARGET = /*#__PURE__*/ Object.freeze({
  CUSTOM: 'custom', TIZEN: 'tizen', WEBOS: 'webos', NONE: 'none',
} as const);
export type TvExitDispatchTarget = (typeof TV_EXIT_TARGET)[keyof typeof TV_EXIT_TARGET];

const enumGuard = <T extends string>(obj: Record<string, T>) =>
  (v: unknown): v is T => typeof v === 'string' && (Object.values(obj) as readonly string[]).includes(v);

/** Runtime guards for closed-world TV device-lab enums. */
export const isTizenInputMethod = /*#__PURE__*/ enumGuard(TIZEN_INPUT_METHOD);
export const isTizenKeyRegistrationMode = /*#__PURE__*/ enumGuard(TIZEN_KEY_MODE);
export const isTvBackAction = /*#__PURE__*/ enumGuard(TV_BACK_ACTION);
export const isTvExitDispatchTarget = /*#__PURE__*/ enumGuard(TV_EXIT_TARGET);

/** Cleanup handle returned by `registerTizenHardwareKeys`. */
export interface TizenHardwareKeysHandle {
  readonly mode: TizenKeyRegistrationMode;
  readonly registeredKeys: readonly string[];
  unregister(): void;
}

/** Result snapshot returned on each Smart TV remote Back press. */
export interface TvBackActionResult {
  readonly action: TvBackAction;
  readonly exitDialogOpen: boolean;
}

/** Configuration options for the Smart TV root-back exit confirmation guard. */
export interface TvExitConfirmationGuardOptions {
  readonly rootRoute?: string;
  readonly runtimeGlobal?: TvRuntimeGlobalLike;
  readonly exitApp?: () => void;
  readonly onRestoreFocus?: () => void;
}

/** State machine preventing silent app termination on Smart TV root Back presses. */
export interface TvExitConfirmationGuard {
  handleBack(currentRoute: string, hasOpenModal?: boolean): TvBackActionResult;
  confirmExit(): TvExitDispatchTarget;
  cancelExit(): void;
  isExitDialogOpen(): boolean;
}

/** Minimal DOM `Document` surface for W3C Page Visibility lifecycle binding. */
export interface VisibilityDocumentLike {
  readonly hidden?: boolean;
  readonly visibilityState?: string;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

/** Minimal DOM `Window` surface for `pagehide` lifecycle binding. */
export interface VisibilityWindowLike {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

/** Configuration options for app visibility suspend/resume lifecycle guards. */
export interface AppVisibilityLifecycleOptions {
  readonly documentTarget?: VisibilityDocumentLike | null;
  readonly windowTarget?: VisibilityWindowLike | null;
  readonly onSuspend: () => void;
  readonly onResume: () => void;
}

/** Idempotent cleanup handle returned by `bindAppVisibilityLifecycle`. */
export interface AppVisibilityLifecycleHandle {
  destroy(): void;
  isSuspended(): boolean;
}

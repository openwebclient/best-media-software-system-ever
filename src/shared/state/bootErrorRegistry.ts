/** Closed-world inline and boot error codes surfaced in connection and boot recovery flows. */
export const BOOT_ERROR_CODE = Object.freeze({
  NETWORK: 'ERR-NET-001',
  AUTH: 'ERR-AUTH-001',
} as const);
export type BootErrorCode = (typeof BOOT_ERROR_CODE)[keyof typeof BOOT_ERROR_CODE];
export type JellyfinInlineErrorCode = BootErrorCode;
const BOOT_ERROR_CODE_SET = new Set<string>(Object.values(BOOT_ERROR_CODE));
export const isBootErrorCode = (value: unknown): value is BootErrorCode =>
  typeof value === 'string' && BOOT_ERROR_CODE_SET.has(value);

/** Closed-world boot failure categories surfaced by fast-fail reachability and boot guards. */
export const BOOT_ERROR_CATEGORY = Object.freeze({
  NETWORK: 'network',
  AUTH: 'auth',
} as const);
export type BootErrorCategory = (typeof BOOT_ERROR_CATEGORY)[keyof typeof BOOT_ERROR_CATEGORY];
const BOOT_ERROR_CATEGORY_SET = new Set<string>(Object.values(BOOT_ERROR_CATEGORY));
export const isBootErrorCategory = (value: unknown): value is BootErrorCategory =>
  typeof value === 'string' && BOOT_ERROR_CATEGORY_SET.has(value);

/** Exhaustive metadata descriptor for a `BootErrorCode`. */
export interface BootErrorDescriptor {
  readonly code: BootErrorCode;
  readonly category: BootErrorCategory;
  readonly title: string;
  readonly defaultMessage: string;
  readonly retryable: boolean;
}

/** Compile-time exhaustive registry coupling every `BootErrorCode` to its descriptor. */
export const BOOT_ERROR_REGISTRY: Readonly<Record<BootErrorCode, BootErrorDescriptor>> = Object.freeze({
  [BOOT_ERROR_CODE.NETWORK]: Object.freeze({
    code: BOOT_ERROR_CODE.NETWORK,
    category: BOOT_ERROR_CATEGORY.NETWORK,
    title: 'Server Unreachable',
    defaultMessage: 'Unable to reach the configured media server.',
    retryable: true,
  }),
  [BOOT_ERROR_CODE.AUTH]: Object.freeze({
    code: BOOT_ERROR_CODE.AUTH,
    category: BOOT_ERROR_CATEGORY.AUTH,
    title: 'Authentication Required',
    defaultMessage: 'Sign in to continue to the configured media server.',
    retryable: true,
  }),
});

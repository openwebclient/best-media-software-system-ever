import { mountMode, type ViewRendererContext } from '../../components/index.ts';

/** Canonical `/auth` view modes supported by `<sbc-auth-gate>`. */
export const AUTH_VIEW_MODE = /*#__PURE__*/ Object.freeze({
  QUICK_CONNECT: 'quick-connect',
  EMAIL: 'email',
  DEVICE_CODE: 'device-code',
  DEVICE: 'device',
} as const);

/** Closed union of `/auth` view modes. */
export type AuthViewMode = (typeof AUTH_VIEW_MODE)[keyof typeof AUTH_VIEW_MODE];

/** Runtime guard for `AuthViewMode`. */
export const isAuthViewMode = (v: unknown): v is AuthViewMode =>
  typeof v === 'string' && (Object.values(AUTH_VIEW_MODE) as readonly string[]).includes(v);

/** Renders the `/auth` QuickConnect, password, or device-code sign-in view. */
export const renderAuthView = ({ app, viewHost }: ViewRendererContext): void => {
  const rawMode = app.backend.capabilities.quickConnect ? AUTH_VIEW_MODE.QUICK_CONNECT : app.targetConfig.authMode;
  const mode: AuthViewMode = isAuthViewMode(rawMode) ? rawMode : AUTH_VIEW_MODE.EMAIL;
  if (mode === AUTH_VIEW_MODE.DEVICE_CODE) void import('../../features/security/index.ts');
  mountMode(viewHost, 'sbc-auth-gate', mode);
};

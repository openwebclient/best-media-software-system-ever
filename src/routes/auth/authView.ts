import { mountMode, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/auth` QuickConnect, password, or device-code sign-in view. */
export const renderAuthView = ({ app, viewHost }: ViewRendererContext): void => {
  const mode = app.backend.capabilities.quickConnect ? 'quick-connect' : app.targetConfig.authMode || 'email';
  if (mode === 'device-code') void import('../../features/security/index.ts');
  mountMode(viewHost, 'sbc-auth-gate', mode);
};

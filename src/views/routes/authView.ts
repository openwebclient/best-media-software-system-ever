import { mountMode, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/auth` QuickConnect, password, or device-code sign-in view. */
export function renderAuthView({ app, viewHost }: ViewRendererContext): void {
  mountMode(viewHost, 'sbc-auth-gate', app.backend.capabilities.quickConnect ? 'quick-connect' : app.targetConfig.authMode || 'email');
}

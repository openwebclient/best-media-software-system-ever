import { mountMode, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/onboarding` first-run walkthrough splash view. */
export function renderOnboardingView({ viewHost }: ViewRendererContext): void {
  mountMode(viewHost, 'sbc-onboarding-splash', 'onboarding');
}

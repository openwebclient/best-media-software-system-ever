import { mountMode, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/onboarding` first-run walkthrough splash view. */
export const renderOnboardingView = ({ viewHost }: ViewRendererContext): void => {
  mountMode(viewHost, 'sbc-onboarding-splash', 'onboarding');
};

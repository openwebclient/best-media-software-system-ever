import { mountMode, type ViewRendererContext } from '../../components/index.ts';
import { COMPOSER_COMPLIANCE_GATE_KIND } from '../../shared/types/index.ts';

/** Renders the `/onboarding` first-run walkthrough splash view. */
export const renderOnboardingView = ({ viewHost }: ViewRendererContext): void => {
  mountMode(viewHost, 'sbc-onboarding-splash', COMPOSER_COMPLIANCE_GATE_KIND.ONBOARDING);
};

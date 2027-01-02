import { mountGate, type ViewRendererContext } from '../../components/index.ts';
import { COMPOSER_COMPLIANCE_GATE_KIND } from '../../shared/types/index.ts';

/** Renders the `/session-expired` re-authentication compliance gate view. */
export const renderSessionExpiredView = ({ viewHost }: ViewRendererContext): void => {
  mountGate(viewHost, { kind: COMPOSER_COMPLIANCE_GATE_KIND.SESSION_EXPIRED });
};

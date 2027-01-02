import { mountGate, type ViewRendererContext } from '../../components/index.ts';
import { COMPOSER_COMPLIANCE_GATE_KIND } from '../../shared/types/index.ts';

/** Renders the `/force-update` minimum client version compliance gate view. */
export const renderForceUpdateView = ({ viewHost }: ViewRendererContext): void => {
  mountGate(viewHost, { kind: COMPOSER_COMPLIANCE_GATE_KIND.FORCE_UPDATE, version: '0.1.0', minVersion: '0.2.0' });
};

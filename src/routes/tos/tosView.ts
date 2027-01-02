import { mountGate, type ViewRendererContext } from '../../components/index.ts';
import { COMPOSER_COMPLIANCE_GATE_KIND } from '../../shared/types/index.ts';

/** Renders the `/tos` terms-of-service acceptance compliance gate view. */
export const renderTosView = ({ viewHost }: ViewRendererContext): void => {
  mountGate(viewHost, { kind: COMPOSER_COMPLIANCE_GATE_KIND.TOS, tosVersion: '2026-01' });
};

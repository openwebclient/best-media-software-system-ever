import { mountGate, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/tos` terms-of-service acceptance compliance gate view. */
export const renderTosView = ({ viewHost }: ViewRendererContext): void => {
  mountGate(viewHost, { kind: 'tos', tosVersion: '2026-01' });
};

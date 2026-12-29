import { mountGate, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/force-update` minimum client version compliance gate view. */
export const renderForceUpdateView = ({ viewHost }: ViewRendererContext): void => {
  mountGate(viewHost, { kind: 'force-update', version: '0.1.0', minVersion: '0.2.0' });
};

import { mountEl, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/wizard` initial server startup setup wizard view. */
export const renderWizardView = ({ viewHost }: ViewRendererContext): void => {
  mountEl(viewHost, 'sbc-setup-wizard');
};

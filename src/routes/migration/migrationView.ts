import { mountAcc, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/migration` guest-to-account migration view. */
export const renderMigrationView = ({ viewHost }: ViewRendererContext): void => {
  mountAcc(viewHost, 'migrate');
};

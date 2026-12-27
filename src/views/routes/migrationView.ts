import { mountAcc, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/migration` guest-to-account migration view. */
export function renderMigrationView({ viewHost }: ViewRendererContext): void {
  mountAcc(viewHost, 'migrate');
}

import { mountEl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/wizard` initial server startup setup wizard view. */
export function renderWizardView({ viewHost }: ViewRendererContext): void {
  mountEl(viewHost, 'sbc-setup-wizard');
}

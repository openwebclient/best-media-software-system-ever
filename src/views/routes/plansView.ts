import { mountEl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/plans` OTT subscription and IAP checkout plans view. */
export function renderPlansView({ app, viewHost }: ViewRendererContext): void {
  mountEl(viewHost, 'sbc-paywall-plans', { billingProvider: app.billing.provider });
}

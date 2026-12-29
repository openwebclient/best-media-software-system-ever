import { mountEl, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/plans` OTT subscription and IAP checkout plans view. */
export const renderPlansView = ({ app, viewHost }: ViewRendererContext): void => {
  mountEl(viewHost, 'sbc-paywall-plans', { billingProvider: app.billing.provider });
};

import { mountEl, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/downloads` offline media queue view. */
export const renderDownloadsView = ({ app, viewHost }: ViewRendererContext): void => {
  mountEl(viewHost, 'sbc-downloads-panel', { downloads: app.downloads.list() });
};

import { mountEl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/downloads` offline media queue view. */
export function renderDownloadsView({ app, viewHost }: ViewRendererContext): void {
  mountEl(viewHost, 'sbc-downloads-panel', { downloads: app.downloads.list() });
}

import { mountEl, renderPanelHeader, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/open-media` local file and network stream launcher view. */
export function renderOpenMediaView({ app, viewHost }: ViewRendererContext): void {
  renderPanelHeader(viewHost, 'Open Media', 'Play local files or HLS/DASH/MP4 streams.');
  mountEl(viewHost, 'sbc-source-launcher', { deviceContext: app.deviceContext, eventBus: app.eventBus });
}

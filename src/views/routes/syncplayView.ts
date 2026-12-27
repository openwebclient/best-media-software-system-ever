import { selectSyncPlayState } from '#selectors';
import { mountEl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/syncplay` group watch party panel view. */
export function renderSyncplayView({ app, viewHost }: ViewRendererContext): void {
  mountEl(viewHost, 'sbc-syncplay-panel', { syncState: selectSyncPlayState(app.syncPlay) });
}

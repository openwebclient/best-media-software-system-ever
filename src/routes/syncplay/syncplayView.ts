import { selectSyncPlayState } from '#selectors';
import { mountEl, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/syncplay` group watch party panel view. */
export const renderSyncplayView = ({ app, viewHost }: ViewRendererContext): void => {
  mountEl(viewHost, 'sbc-syncplay-panel', { syncState: selectSyncPlayState(app.syncPlay) });
};

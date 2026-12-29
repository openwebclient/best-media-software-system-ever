import { selectCatalogState, selectSelectedItem } from '#selectors';
import { mountEl, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/metadata/:id` item metadata editor and identification view. */
export const renderMetadataView = ({ route, state, viewHost }: ViewRendererContext): void => {
  const s = selectSelectedItem(state) || selectCatalogState(state).hero;
  mountEl(viewHost, 'sbc-metadata-editor', {
    item: { id: String(route.params['id'] || s?.['id'] || 'item-1'), title: String(s?.['title'] || 'Untitled'), overview: String(s?.['synopsis'] || ''), rating: String(s?.['rating'] || 'NR') },
  });
};

import { selectCatalogState, selectSelectedItem } from '#selectors';
import { mountEl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/metadata/:id` item metadata editor and identification view. */
export function renderMetadataView({ route, state, viewHost }: ViewRendererContext): void {
  const s = selectSelectedItem(state) || selectCatalogState(state).hero;
  mountEl(viewHost, 'sbc-metadata-editor', {
    item: { id: String(route.params['id'] || s?.['id'] || 'item-1'), title: String(s?.['title'] || 'Untitled'), overview: String(s?.['synopsis'] || ''), rating: String(s?.['rating'] || 'NR') },
  });
}

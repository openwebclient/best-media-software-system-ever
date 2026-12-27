import { selectCatalogState } from '#selectors';
import { toCatalogCard } from '../renderers/catalogHelpers.ts';
import { mountEl, renderPanelHeader, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/search` catalog search view with optional virtual keyboard. */
export function renderSearchView({ app, state, viewHost }: ViewRendererContext): void {
  renderPanelHeader(viewHost, 'Search Catalog', 'Search by title, genre, or keyword.');
  const c = selectCatalogState(state);
  mountEl(viewHost, 'sbc-search-view', { query: c.query, results: c.searchResults.map(toCatalogCard), showVirtualKeyboard: Boolean(app.deviceContext.requiresVirtualKeyboard) });
}

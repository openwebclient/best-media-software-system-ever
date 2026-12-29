import { selectCatalogState } from '#selectors';
import { toCatalogCard } from '../../features/catalog/index.ts';
import { mountEl, renderPanelHeader, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/search` catalog search view with optional virtual keyboard. */
export const renderSearchView = ({ app, state, viewHost }: ViewRendererContext): void => {
  renderPanelHeader(viewHost, 'Search Catalog', 'Search by title, genre, or keyword.');
  const c = selectCatalogState(state);
  mountEl(viewHost, 'sbc-search-view', { query: c.query, results: c.searchResults.map(toCatalogCard), showVirtualKeyboard: Boolean(app.deviceContext.requiresVirtualKeyboard) });
};

import { selectWatchlist } from '#selectors';
import { toCatalogCard } from '../renderers/catalogHelpers.ts';
import { renderListOrEmpty, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/watchlist` saved titles view. */
export function renderWatchlistView({ state, viewHost }: ViewRendererContext): void {
  renderListOrEmpty(viewHost, 'My List', 'Saved titles appear here.', 'Empty list. Use <strong>+ Add to List</strong>.', selectWatchlist(state).map(toCatalogCard));
}

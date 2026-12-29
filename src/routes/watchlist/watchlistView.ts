import { selectWatchlist } from '#selectors';
import { toCatalogCard } from '../../features/catalog/index.ts';
import { renderListOrEmpty, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/watchlist` saved titles view. */
export const renderWatchlistView = ({ state, viewHost }: ViewRendererContext): void => {
  renderListOrEmpty(viewHost, 'My List', 'Saved titles appear here.', 'Empty list. Use <strong>+ Add to List</strong>.', selectWatchlist(state).map(toCatalogCard));
};

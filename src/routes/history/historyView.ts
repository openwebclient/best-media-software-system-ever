import { selectWatchHistory } from '#selectors';
import { toCatalogCard } from '../../features/catalog/index.ts';
import { renderListOrEmpty, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/history` recently played titles view. */
export function renderHistoryView({ state, viewHost }: ViewRendererContext): void {
  renderListOrEmpty(viewHost, 'Watch History', 'Recently played titles and streams.', 'No watch history yet.', selectWatchHistory(state).map(toCatalogCard));
}

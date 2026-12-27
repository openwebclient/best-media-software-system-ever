import { selectCatalogState, selectSelectedItem } from '#selectors';
import { mountEl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/community/:id` trailer preview and viewer comments view. */
export function renderCommunityView({ route, state, viewHost }: ViewRendererContext): void {
  const s = selectSelectedItem(state) || selectCatalogState(state).hero, id = String(route.params['id'] || s?.['id'] || 'item-1');
  mountEl(viewHost, 'sbc-trailer-preview', { item: { itemId: id, title: String(s?.['title'] || 'Featured'), posterUrl: String(s?.['backdropUrl'] || s?.['posterUrl'] || ''), trailerUrl: String(s?.['trailerUrl'] || 'https://archive.org/download/ElephantsDream/ed_1024_512kb.mp4') } });
  mountEl(viewHost, 'sbc-community-panel', { itemId: id, comments: [{ id: 'c-1', author: 'Viewer01', body: 'Great soundtrack.', rating: 5 }, { id: 'c-2', author: 'Viewer02', body: 'Unexpected ending.', spoiler: true, rating: 5 }] });
}

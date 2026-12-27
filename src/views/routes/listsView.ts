import { mountEl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/lists` user-curated custom media lists view. */
export function renderListsView({ viewHost }: ViewRendererContext): void {
  mountEl(viewHost, 'sbc-custom-lists', { lists: [{ id: 'list-weekend', name: 'Weekend Queue', itemIds: ['item-1', 'item-2'] }] });
}

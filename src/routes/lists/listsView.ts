import { mountEl, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/lists` user-curated custom media lists view. */
export const renderListsView = ({ viewHost }: ViewRendererContext): void => {
  mountEl(viewHost, 'sbc-custom-lists', { lists: [{ id: 'list-weekend', name: 'Weekend Queue', itemIds: ['item-1', 'item-2'] }] });
};

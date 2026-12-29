import { selectCatalogState, selectIsItemInWatchlist, selectSelectedItem } from '#selectors';
import { toRecordArray } from '#utils';
import { findLiveChannelAsDetails, toContentDetailsItem } from '../../features/catalog/index.ts';
import { buildComposerDetailsItem } from '../../features/catalog/index.ts';
import { mountEl, resolveCatalogArtworkUrl, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/details/:id` item details view inside `<sbc-content-details>`. */
export const renderDetailsView = ({ route, state, viewHost }: ViewRendererContext): void => {
  const cat = selectCatalogState(state);
  const sel = toContentDetailsItem(selectSelectedItem(state));
  const rid = route?.params?.['id'];

  const byId = rid && sel?.id !== rid
    ? (cat.rails.flatMap((r) => toRecordArray(r['items'])).map(toContentDetailsItem).find((x) => x?.id === rid) ?? findLiveChannelAsDetails(state, rid))
    : null;
  const raw = byId || sel || toContentDetailsItem(cat.hero);
  if (!raw) { mountEl(viewHost, 'sbc-content-details', { item: null }); return; }

  const id = String(raw.id ?? ''), inWatchlist = selectIsItemInWatchlist(state, id);
  const art = resolveCatalogArtworkUrl(id, raw.backdropUrl ?? raw.posterUrl);
  mountEl(viewHost, 'sbc-content-details', { inWatchlist, item: buildComposerDetailsItem(raw, inWatchlist, art) });
};

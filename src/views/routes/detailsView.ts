import { selectCatalogState, selectIsItemInWatchlist, selectSelectedItem } from '#selectors';
import { toRecordArray } from '#utils';
import { findLiveChannelAsDetails, toContentDetailsItem } from '../renderers/catalogHelpers.ts';
import { buildComposerDetailsItem } from '../renderers/detailsPayload.ts';
import { mountEl, resolveCatalogArtworkUrl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/details/:id` item details view inside `<sbc-content-details>`. */
export function renderDetailsView({ route, state, viewHost }: ViewRendererContext): void {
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
}

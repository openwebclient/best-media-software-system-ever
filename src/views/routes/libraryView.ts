import { DEFAULT_LIVE_CHANNELS } from 'shared-browser-client-components';
import { selectLibraries, selectLiveTvState, selectSelectedItem } from '#selectors';
import { isRecord, toRecordArray } from '#utils';
import { collectSeedCatalog, toRecordList } from '../renderers/catalogHelpers.ts';
import { buildLibraryCollectionDetails, LIB_FALLBACK_NAMES } from '../renderers/detailsPayload.ts';
import { mountEl, resolveCatalogArtworkUrl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders a `/library/:id` collection view inside `<sbc-content-details>` (`contentKind: 'collection'`). */
export function renderLibraryView({ route, state, viewHost }: ViewRendererContext): void {
  const libId = decodeURIComponent(String(route.params['id'] || 'all'));
  const lib = selectLibraries(state).find((l) => l.id === libId) ?? {
    id: libId, name: LIB_FALLBACK_NAMES[libId] ?? libId, kind: libId === 'lib-livetv' ? 'livetv' : 'mixed',
  };

  const sel = selectSelectedItem(state);
  let items: Array<Record<string, unknown>>;

  if (isRecord(sel) && sel['id'] === libId && Array.isArray(sel['collectionItems'])) {
    items = toRecordArray(sel['collectionItems']);
  } else if (libId === 'lib-livetv' || lib.kind === 'livetv') {
    const ch = selectLiveTvState(state).channels;
    items = ch.length > 0 ? ch : toRecordList(DEFAULT_LIVE_CHANNELS);
  } else {
    items = collectSeedCatalog(state).filter((it) => libId === 'all' || it['libraryId'] === libId);
  }

  mountEl(viewHost, 'sbc-content-details', { item: buildLibraryCollectionDetails(lib, items, resolveCatalogArtworkUrl) });
}

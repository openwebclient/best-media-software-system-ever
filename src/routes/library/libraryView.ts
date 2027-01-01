import { DEFAULT_LIVE_CHANNELS } from '@openwebclient/backend-mock';
import { selectLibraries, selectLiveTvState, selectSelectedItem } from '#selectors';
import { isLiveTvLibrary, LIBRARY_KIND, WELL_KNOWN_LIBRARY_ID } from '#types';
import { isRecord, toRecordArray } from '#utils';
import {
  buildLibraryCollectionDetails,
  collectSeedCatalog,
  LIB_FALLBACK_NAMES,
  toRecordList,
  type CatalogItemRecord,
} from '../../features/catalog/index.ts';
import { mountEl, resolveCatalogArtworkUrl, type ViewRendererContext } from '../../components/index.ts';

/** Renders a `/library/:id` collection view inside `<sbc-content-details>` (`contentKind: 'collection'`). */
export const renderLibraryView = ({ route, state, viewHost }: ViewRendererContext): void => {
  const libId = decodeURIComponent(String(route.params['id'] || WELL_KNOWN_LIBRARY_ID.ALL));
  const lib = selectLibraries(state).find((l) => l.id === libId) ?? {
    id: libId, name: LIB_FALLBACK_NAMES[libId] ?? libId, kind: libId === WELL_KNOWN_LIBRARY_ID.LIVE_TV ? LIBRARY_KIND.LIVE_TV : LIBRARY_KIND.MIXED,
  };

  const sel = selectSelectedItem(state);
  let items: Array<CatalogItemRecord>;

  if (isRecord(sel) && sel['id'] === libId && Array.isArray(sel['collectionItems'])) {
    items = toRecordArray(sel['collectionItems']);
  } else if (isLiveTvLibrary(lib)) {
    const ch = selectLiveTvState(state).channels;
    items = ch.length > 0 ? ch : toRecordList(DEFAULT_LIVE_CHANNELS);
  } else {
    items = collectSeedCatalog(state).filter((it) => libId === WELL_KNOWN_LIBRARY_ID.ALL || it['libraryId'] === libId);
  }

  mountEl(viewHost, 'sbc-content-details', { item: buildLibraryCollectionDetails(lib, items, resolveCatalogArtworkUrl) });
};

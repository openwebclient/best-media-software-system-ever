import {
  CATALOG_GENRE_FILTERS,
  CATALOG_LOAD_TEST_SCALES,
  inferCatalogCategory,
  readClosestDataAttr,
} from '@openwebclient/app-kit/catalog';
import { DEFAULT_SEED_ITEMS, buildLoadTestCatalog } from '@openwebclient/backend-mock';
import { CATALOG_FILTER_SCOPE } from '#types';
import { collectSeedCatalog, toCatalogCard, toRecordList } from '../../features/catalog/index.ts';
import { mountEl, renderPanelHeader, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/browse` catalog view with genre filter pills, scale toggles, and `<sbc-recycler-rail>`. */
export const renderBrowseView = ({ state, viewHost }: ViewRendererContext): void => {
  renderPanelHeader(viewHost, 'Browse Open-Source Catalog', 'Filter 8 genres or +108 / +250 / +500 clones.');
  const baseItems = collectSeedCatalog(state);
  let activeCategory: string = CATALOG_FILTER_SCOPE.ALL, activeScale = 0;

  const makeRow = (attr: 'category' | 'scale', items: ReadonlyArray<readonly [string | number, string]>, aria: string, onPick: (v: string) => void) => {
    const row = mountEl(viewHost, 'div', (r) => {
      r.className = 'bmsse-filter-row';
      r.setAttribute?.('role', 'radiogroup');
      r.setAttribute?.('aria-label', aria);
      r.innerHTML = items.map(([k, lbl]) => `<button type="button" class="bmsse-filter-pill${k === items[0]?.[0] ? ' active' : ''}" data-${attr}="${k}" data-focusable="true">${lbl}</button>`).join('');
    });
    row.addEventListener?.('click', (e: Event) => {
      const val = readClosestDataAttr(e.target, `button[data-${attr}]`, attr);
      if (!val) return;
      row.querySelectorAll?.<HTMLButtonElement>(`button[data-${attr}]`).forEach((b) => b.classList?.toggle('active', b.dataset?.[attr] === val));
      onPick(val);
    });
  };

  makeRow('category', CATALOG_GENRE_FILTERS, 'Genre filter', (v) => { activeCategory = v; syncRail(); });
  makeRow('scale', CATALOG_LOAD_TEST_SCALES, 'Clone scale', (v) => { const n = Number(v); if (Number.isFinite(n) && n >= 0) { activeScale = n; syncRail(); } });
  const rail = mountEl(viewHost, 'sbc-recycler-rail');

  const syncRail = (): void => {
    const raw = activeScale > 0
      ? toRecordList(buildLoadTestCatalog(
          (baseItems.length ? baseItems : DEFAULT_SEED_ITEMS).map((it) => ({
            id: String(it.id ?? ''),
            title: String(it.title ?? ''),
            ...(it.kind !== undefined ? { kind: it.kind } : {}),
            ...(it.rating !== undefined ? { rating: it.rating } : {}),
            ...(it.durationLabel !== undefined ? { durationLabel: it.durationLabel } : {}),
            ...(it.posterUrl !== undefined ? { posterUrl: it.posterUrl } : {}),
            ...(it.backdropUrl !== undefined ? { backdropUrl: it.backdropUrl } : {}),
            ...(it.artSlug !== undefined ? { artSlug: it.artSlug } : {}),
            ...(it.libraryId !== undefined ? { libraryId: it.libraryId } : {}),
            ...(it.isLive !== undefined ? { isLive: it.isLive } : {}),
          })),
          (baseItems.length || DEFAULT_SEED_ITEMS.length) + activeScale,
        ))
      : baseItems;

    const filtered = activeCategory === CATALOG_FILTER_SCOPE.ALL ? raw : raw.filter((it) => {
      const genres = Array.isArray(it['genres']) ? it['genres'].map(String) : undefined;
      return inferCatalogCategory(genres, Boolean(it['isLive'])) === activeCategory;
    });
    rail.titleText = `${activeCategory === CATALOG_FILTER_SCOPE.ALL ? 'All Open-Source Titles' : activeCategory.toUpperCase()} (${filtered.length})`;
    rail.items = filtered.map(toCatalogCard);
  };
  syncRail();
};

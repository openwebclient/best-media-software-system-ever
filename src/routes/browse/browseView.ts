import {
  CATALOG_GENRE_FILTERS,
  CATALOG_LOAD_TEST_SCALES,
  inferCatalogCategory,
  readClosestDataAttr,
} from '@openwebclient/app-kit/catalog';
import { DEFAULT_SEED_ITEMS, buildLoadTestCatalog } from '@openwebclient/backend-contract';
import { collectSeedCatalog, toCatalogCard, toRecordList } from '../../features/catalog/index.ts';
import { mountEl, renderPanelHeader, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/browse` catalog view with genre filter pills, scale toggles, and `<sbc-recycler-rail>`. */
export const renderBrowseView = ({ state, viewHost }: ViewRendererContext): void => {
  renderPanelHeader(viewHost, 'Browse Open-Source Catalog', 'Filter by 8 genres or test 108 / 250 / 500-item rails.');
  const baseItems = collectSeedCatalog(state);
  let activeCategory = 'all', activeScale = 0;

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

  makeRow('category', CATALOG_GENRE_FILTERS, 'Filter catalog by genre', (v) => { activeCategory = v; syncRail(); });
  makeRow('scale', CATALOG_LOAD_TEST_SCALES, 'Catalog load-test scale', (v) => { const n = Number(v); if (Number.isFinite(n) && n >= 0) { activeScale = n; syncRail(); } });
  const rail = mountEl(viewHost, 'sbc-recycler-rail');

  const syncRail = (): void => {
    const rawPool = activeScale > baseItems.length ? toRecordList(buildLoadTestCatalog(DEFAULT_SEED_ITEMS, activeScale)) : baseItems;
    const filtered = activeCategory === 'all' ? rawPool : rawPool.filter((it) => {
      const genres = Array.isArray(it['genres']) ? it['genres'].map(String) : undefined;
      return inferCatalogCategory(genres, Boolean(it['isLive'])) === activeCategory;
    });
    rail.titleText = activeCategory === 'all' ? `All Open-Source Titles (${filtered.length})` : `${activeCategory.toUpperCase()} (${filtered.length})`;
    rail.items = filtered.map(toCatalogCard);
  };
  syncRail();
};

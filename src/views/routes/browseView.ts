import { DEFAULT_SEED_ITEMS, buildLoadTestCatalog } from 'shared-browser-client-components';
import { isRecord } from '#utils';
import { collectSeedCatalog, toCatalogCard, toRecordList } from '../renderers/catalogHelpers.ts';
import { mountEl, renderPanelHeader, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

const GENRE_FILTERS: ReadonlyArray<readonly [string, string]> = [
  ['all', 'All Titles'], ['anime', 'Anime & Animation'], ['combat', 'Boxing & Combat'],
  ['scifi', 'Sci-Fi & Cyber'], ['noir', 'Film Noir'], ['documentary', 'Space & Nature'],
  ['music', 'Concerts & Music'], ['sports', 'Sports Arena'],
];
const SCALE_OPTIONS: ReadonlyArray<readonly [number, string]> = [
  [0, 'Curated · Real Catalog'], [108, 'Load Test · 108 Clones'], [250, 'Load Test · 250 Clones'], [500, 'Stress · 500 Clones'],
];
const GENRE_BUCKETS: ReadonlyArray<readonly [string, RegExp]> = [
  ['combat', /boxing|combat|mma/], ['noir', /noir|thriller/], ['music', /music|concert|ambient/],
  ['sports', /arena|sports/], ['anime', /anime|fantasy/], ['documentary', /documentary|science|nature|space/],
];

function inferGenreBucket(genres: unknown, isLive?: unknown): string {
  if (isLive) return 'live';
  const joined = (Array.isArray(genres) ? genres : []).join(' ').toLowerCase();
  return GENRE_BUCKETS.find(([, rx]) => rx.test(joined))?.[0] ?? 'scifi';
}

/** Renders the `/browse` catalog view with genre filter pills, scale toggles, and `<sbc-recycler-rail>`. */
export function renderBrowseView({ state, viewHost }: ViewRendererContext): void {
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
      const t: unknown = e.target;
      const btn: unknown = isRecord(t) && typeof t['closest'] === 'function' ? Reflect.apply(t['closest'], t, [`button[data-${attr}]`]) : null;
      const val = isRecord(btn) && isRecord(btn['dataset']) ? btn['dataset'][attr] : undefined;
      if (typeof val !== 'string' || !val) return;
      row.querySelectorAll?.<HTMLButtonElement>(`button[data-${attr}]`).forEach((b) => b.classList?.toggle('active', b.dataset?.[attr] === val));
      onPick(val);
    });
  };

  makeRow('category', GENRE_FILTERS, 'Filter catalog by genre', (v) => { activeCategory = v; syncRail(); });
  makeRow('scale', SCALE_OPTIONS, 'Catalog load-test scale', (v) => { const n = Number(v); if (Number.isFinite(n) && n >= 0) { activeScale = n; syncRail(); } });
  const rail = mountEl(viewHost, 'sbc-recycler-rail');

  const syncRail = (): void => {
    const rawPool = activeScale > baseItems.length ? toRecordList(buildLoadTestCatalog(DEFAULT_SEED_ITEMS, activeScale)) : baseItems;
    const filtered = activeCategory === 'all' ? rawPool : rawPool.filter((it) => inferGenreBucket(it['genres'], it['isLive']) === activeCategory);
    rail.titleText = activeCategory === 'all' ? `All Open-Source Titles (${filtered.length})` : `${activeCategory.toUpperCase()} (${filtered.length})`;
    rail.items = filtered.map(toCatalogCard);
  };
  syncRail();
}

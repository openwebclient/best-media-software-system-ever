import {
  DEFAULT_SEED_ITEMS,
  buildLoadTestCatalog,
  type CarouselCardItem,
  type SbcRecyclerRail,
} from 'shared-browser-client-components';
import { selectCatalogState } from '../../selectors/index.ts';
import { enrichCarouselCardArtwork, mountEl, renderPanelHeader, type ViewRendererContext } from './rendererPrimitives.ts';

const GENRE_FILTERS: ReadonlyArray<readonly [string, string]> = Object.freeze([
  ['all', 'All Titles'], ['anime', 'Anime & Animation'], ['combat', 'Boxing & Combat'],
  ['scifi', 'Sci-Fi & Cyber'], ['noir', 'Film Noir'], ['documentary', 'Space & Nature'],
  ['music', 'Concerts & Music'], ['sports', 'Sports Arena'],
]);
const SCALE_OPTIONS: ReadonlyArray<readonly [number, string]> = Object.freeze([
  [0, 'Curated · Real Catalog'], [108, 'Load Test · 108 Clones'], [250, 'Load Test · 250 Clones'], [500, 'Stress · 500 Clones'],
]);

/** Converts a read-only object array into plain record entries without unsafe type casts. */
export const toRecordList = (list: ReadonlyArray<object>): Array<Record<string, unknown>> =>
  list.map((entry) => ({ ...entry }));

function inferGenreBucket(genres: unknown, isLive?: unknown): string {
  if (isLive) return 'live';

  const joined = (Array.isArray(genres) ? genres : []).join(' ').toLowerCase();
  if (/boxing|combat|mma/.test(joined)) return 'combat';
  if (/noir|thriller/.test(joined)) return 'noir';
  if (/music|concert|ambient/.test(joined)) return 'music';

  if (/arena|sports/.test(joined)) return 'sports';
  if (/anime|fantasy/.test(joined)) return 'anime';
  if (/documentary|science|nature|space/.test(joined)) return 'documentary';
  return 'scifi';
}

/** Deduplicates catalog items across hydrated rails, falling back to built-in seed items when sparse. */
export function collectSeedCatalog(state: ViewRendererContext['state']): Array<Record<string, unknown>> {
  const seen = new Set<string>();
  const out: Array<Record<string, unknown>> = [];

  for (const rail of selectCatalogState(state).rails) {
    const items = Array.isArray(rail['items']) ? (rail['items'] as Array<Record<string, unknown>>) : [];
    for (const it of items) {
      const id = String(it['id'] ?? '');
      if (id && !seen.has(id)) { seen.add(id); out.push(it); }
    }
  }
  return out.length >= DEFAULT_SEED_ITEMS.length ? out : toRecordList(DEFAULT_SEED_ITEMS);
}

/** Renders the `/browse` catalog view with 8 genre filter pills, 108/250/500 virtualized scale toggles, and `<sbc-recycler-rail>`. */
export function renderBrowseCatalogView({ state, viewHost }: ViewRendererContext): void {
  renderPanelHeader(
    viewHost,
    'Browse Full Open-Source Catalog',
    'Filter curated titles across 8 genres — plus instant 108 / 250 / 500-item virtualized &lt;sbc-recycler-rail&gt; load-test modes for benchmarking memory reclamation and LRUD.',
  );

  const baseItems = collectSeedCatalog(state);
  let activeCategory = 'all';
  let activeScale = 0;

  const genreRow = mountEl<HTMLDivElement>(viewHost, 'div', (row) => {
    row.className = 'bmsse-filter-row';
    row.setAttribute?.('role', 'radiogroup');
    row.setAttribute?.('aria-label', 'Filter catalog by genre');
    row.innerHTML = GENRE_FILTERS.map(([k, lbl]) =>
      `<button type="button" class="bmsse-filter-pill${k === 'all' ? ' active' : ''}" data-category="${k}" data-focusable="true">${lbl}</button>`,
    ).join('');
  });

  const scaleRow = mountEl<HTMLDivElement>(viewHost, 'div', (row) => {
    row.className = 'bmsse-filter-row';
    row.setAttribute?.('role', 'radiogroup');
    row.setAttribute?.('aria-label', 'Catalog load-test scale');
    row.innerHTML = SCALE_OPTIONS.map(([n, lbl]) =>
      `<button type="button" class="bmsse-filter-pill${n === 0 ? ' active' : ''}" data-scale="${n}" data-focusable="true">${lbl}</button>`,
    ).join('');
  });

  const rail = mountEl<SbcRecyclerRail>(viewHost, 'sbc-recycler-rail');

  const syncRail = (): void => {
    const rawPool = activeScale > baseItems.length ? toRecordList(buildLoadTestCatalog(DEFAULT_SEED_ITEMS, activeScale)) : baseItems;
    const filtered = activeCategory === 'all' ? rawPool : rawPool.filter((it) => inferGenreBucket(it['genres'], it['isLive']) === activeCategory);

    rail.titleText = activeCategory === 'all' ? `All Open-Source Titles (${filtered.length})` : `${activeCategory.toUpperCase()} (${filtered.length})`;
    rail.items = filtered.map((it) => enrichCarouselCardArtwork({
      id: String(it['id'] ?? ''), title: String(it['title'] ?? ''),
      kind: typeof it['kind'] === 'string' ? it['kind'] : undefined,
      rating: typeof it['rating'] === 'string' ? it['rating'] : undefined,
      durationLabel: typeof it['durationLabel'] === 'string' ? it['durationLabel'] : undefined,
      posterUrl: typeof it['posterUrl'] === 'string' ? it['posterUrl'] : undefined,
      backdropUrl: typeof it['backdropUrl'] === 'string' ? it['backdropUrl'] : undefined,
      artSlug: it['artSlug'],
    } as CarouselCardItem));

    genreRow.querySelectorAll?.<HTMLButtonElement>('button[data-category]').forEach((b) => b.classList?.toggle('active', b.dataset?.['category'] === activeCategory));
    scaleRow.querySelectorAll?.<HTMLButtonElement>('button[data-scale]').forEach((b) => b.classList?.toggle('active', Number(b.dataset?.['scale']) === activeScale));
  };

  genreRow.addEventListener?.('click', (e: Event) => {
    const btn = (e.target as HTMLElement | null)?.closest?.<HTMLButtonElement>('button[data-category]');
    if (btn?.dataset?.['category']) { activeCategory = btn.dataset['category']; syncRail(); }
  });
  scaleRow.addEventListener?.('click', (e: Event) => {
    const btn = (e.target as HTMLElement | null)?.closest?.<HTMLButtonElement>('button[data-scale]');
    const next = Number(btn?.dataset?.['scale']);
    if (Number.isFinite(next) && next >= 0) { activeScale = next; syncRail(); }
  });

  syncRail();
}

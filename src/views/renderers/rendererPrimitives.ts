import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import type { CarouselCardItem, RouteState, SbcCarousel } from 'shared-browser-client-components';
import type { ComposerApp, ComposerState } from '../../types.ts';

const SEED_ART: Readonly<Record<string, string>> = Object.freeze({
  'feature-001': 'sintel', 'series-002': 'fleischer', 'music-003': 'concert', 'doc-004': 'boxing', 'doc-005': 'boxing',
  'combat-006': 'arena', 'scifi-001': 'scifi', 'scifi-007': 'cyberpunk', 'scifi-008': 'cosmos', 'anime-009': 'clockwork', 'anime-010': 'forest', 'doc-011': 'cosmos',
});
const ART_SLUGS = new Set([...Object.values(SEED_ART), 'noir', 'nature']);

/** Shared rendering context passed to each route view renderer in `VIEW_RENDERERS`. */
export interface ViewRendererContext {
  app: ComposerApp;
  view: string;
  route: RouteState;
  state: ComposerState;
  viewHost: HTMLElement;
}

/** Creates a custom element, optionally configures it, appends it to `viewHost`, and returns it. */
export function mountEl<T extends HTMLElement>(viewHost: HTMLElement, tag: string, init?: (el: T) => void): T {
  const el = document.createElement(tag) as T;
  init?.(el);
  viewHost.appendChild(el);
  return el;
}

/** Resolves studio-grade raster artwork for built-in seed catalog items while preserving live server URLs. */
export function resolveCatalogArtworkUrl(id: string, rawUrl: unknown, artSlug?: unknown): string | undefined {
  if (typeof rawUrl === 'string' && /^https?:\/\//i.test(rawUrl)) return rawUrl;
  const slug = (typeof artSlug === 'string' && ART_SLUGS.has(artSlug) ? artSlug : null) ?? SEED_ART[id] ?? null;
  if (slug) return typeof window !== 'undefined' ? resolveStaticAssetUrl(`artwork/${slug}.jpg`) : `./artwork/${slug}.jpg`;
  return typeof rawUrl === 'string' ? rawUrl : undefined;
}

/** Enriches a catalog card item with resolved studio key-art URLs when using built-in seed data. */
export function enrichCarouselCardArtwork(item: CarouselCardItem): CarouselCardItem {
  const r = resolveCatalogArtworkUrl(String(item.id ?? ''), item.backdropUrl ?? item.posterUrl, (item as Record<string, unknown>)['artSlug']);
  return r ? { ...item, posterUrl: r, backdropUrl: r } : item;
}

const PRIMITIVES_STYLE_ID = 'bmsse-renderer-primitives';
const PRIMITIVES_CSS = [
  '.bmsse-panel-header h1{margin:0 0 .25rem;font-family:var(--sbc-font-display,system-ui,sans-serif);font-size:1.42rem;font-weight:900;letter-spacing:-.02em;color:var(--sbc-text,#f5f7fa)}',
  '.bmsse-panel-header p{margin:0;color:var(--sbc-text-muted,#94a3b8);font-size:.9rem}',
  '.bmsse-filter-row{display:flex;flex-wrap:wrap;gap:.5rem}',
  '.bmsse-filter-pill{min-height:40px;padding:.48rem .96rem;border-radius:var(--sbc-radius-pill,999px);border:1px solid var(--sbc-border,rgba(255,255,255,.14));background:var(--sbc-surface,#14161d);color:var(--sbc-text,#f5f7fa);font-size:.84rem;font-weight:700;cursor:pointer;touch-action:manipulation}',
  '.bmsse-filter-pill.active{background:#fff;color:#0b0c10;border-color:#fff}',
  ':root[data-theme="light"] .bmsse-filter-pill.active{background:#0f172a;color:#fff;border-color:#0f172a}',
  '.bmsse-filter-pill:hover,.bmsse-filter-pill:focus-visible{border-color:var(--sbc-border-accent,#fff);box-shadow:var(--sbc-focus-glow,0 0 0 2px rgba(255,255,255,.85));outline:none}',
  '.bmsse-empty-card{background:var(--sbc-surface,#14161d);border:1px dashed var(--sbc-border-strong,rgba(255,255,255,.24));border-radius:var(--sbc-radius-md,14px);padding:2rem;text-align:center;color:var(--sbc-text-secondary,#cbd2dc)}',
].join('');

function ensureRendererStyles(host: HTMLElement): void {
  const doc = host.ownerDocument;
  if (!doc?.head?.appendChild || doc.getElementById?.(PRIMITIVES_STYLE_ID)) return;

  const style = doc.createElement('style');
  style.id = PRIMITIVES_STYLE_ID;
  style.textContent = PRIMITIVES_CSS;
  doc.head.appendChild(style);
}

/** Appends a Workbench-parity `.bmsse-panel-header` (`<h1>` + plain-language `<p>`) to a view container. */
export function renderPanelHeader(host: HTMLElement, title: string, subtitle: string): HTMLElement {
  ensureRendererStyles(host);
  return mountEl<HTMLDivElement>(host, 'div', (el) => {
    el.className = 'bmsse-panel-header';
    el.innerHTML = `<h1>${title}</h1><p>${subtitle}</p>`;
  });
}

/** Renders a titled carousel view or a friendly `.bmsse-empty-card` callout alongside a hidden carousel. */
export function renderListOrEmpty(
  viewHost: HTMLElement,
  title: string,
  subtitle: string,
  emptyHtml: string,
  items: CarouselCardItem[],
): void {
  renderPanelHeader(viewHost, title, subtitle);
  if (items.length === 0) {
    mountEl<HTMLDivElement>(viewHost, 'div', (d) => { d.className = 'bmsse-empty-card'; d.innerHTML = emptyHtml; });
  }
  mountEl<SbcCarousel>(viewHost, 'sbc-carousel', (el) => {
    el.titleText = `${title} (${items.length})`;
    el.items = items;
    if (items.length === 0) el.hidden = true;
  });
}

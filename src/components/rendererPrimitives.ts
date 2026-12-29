import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import type { RouteState } from '@build-once-spa/client-router';
import type { ProfileRecord } from '@openwebclient/backend-contract';
import type { SbcComplianceGate } from '@openwebclient/ui-account';
import type { CarouselCardItem } from '@openwebclient/ui-catalog';
import type { EndSlateItem } from '@openwebclient/ui-player-chrome';
import type { ComposerApp, ComposerState } from '#types';
import { isRecord, pickStrings, readOptString } from '#utils';
import type { PlayerMountContext } from '#types';

const SEED_ART: Readonly<Record<string, string>> = {
  'feature-001': 'sintel', 'series-002': 'fleischer', 'music-003': 'concert', 'doc-004': 'boxing', 'doc-005': 'boxing',
  'combat-006': 'arena', 'scifi-001': 'scifi', 'scifi-007': 'cyberpunk', 'scifi-008': 'cosmos', 'anime-009': 'clockwork', 'anime-010': 'forest', 'doc-011': 'cosmos',
};
const ART_SLUGS = new Set([...Object.values(SEED_ART), 'noir', 'nature']);

/** Shared rendering context passed to each route view renderer. */
export interface ViewRendererContext {
  app: ComposerApp;
  view: string;
  route: RouteState;
  state: ComposerState;
  viewHost: HTMLElement;
  playerContext?: PlayerMountContext;
}

/** Creates a custom element, configures it via callback or property map, appends it to `viewHost`, and returns it. */
export const mountEl = <K extends keyof HTMLElementTagNameMap>(
  viewHost: HTMLElement,
  tag: K,
  init?: ((el: HTMLElementTagNameMap[K]) => void) | Partial<HTMLElementTagNameMap[K]>,
): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  if (typeof init === 'function') init(el);
  else if (init) Object.assign(el, init);
  viewHost.appendChild(el);
  return el;
};

/** Resolves studio-grade raster artwork for built-in seed catalog items while preserving live server URLs. */
export const resolveCatalogArtworkUrl = (id: string, rawUrl: unknown, artSlug?: unknown): string | undefined => {
  if (typeof rawUrl === 'string' && /^https?:\/\//i.test(rawUrl)) return rawUrl;
  const slug = (typeof artSlug === 'string' && ART_SLUGS.has(artSlug) ? artSlug : null) ?? SEED_ART[id] ?? null;
  if (slug) return typeof window !== 'undefined' ? resolveStaticAssetUrl(`artwork/${slug}.jpg`) : `./artwork/${slug}.jpg`;
  return typeof rawUrl === 'string' ? rawUrl : undefined;
};

/** Enriches a catalog card item with resolved studio key-art URLs when using built-in seed data. */
export const enrichCarouselCardArtwork = (item: CarouselCardItem): CarouselCardItem => {
  const artSlug: unknown = Reflect.get(item, 'artSlug');
  const r = resolveCatalogArtworkUrl(String(item.id ?? ''), item.backdropUrl ?? item.posterUrl, artSlug);
  return r ? { ...item, posterUrl: r, backdropUrl: r } : item;
};

/** Appends a Workbench-parity `.bmsse-panel-header` (`<h1>` + `<p>`) to a view container. */
export const renderPanelHeader = (host: HTMLElement, title: string, subtitle: string): HTMLElement => {
  return mountEl(host, 'div', { className: 'bmsse-panel-header', innerHTML: `<h1>${title}</h1><p>${subtitle}</p>` });
};

/** Renders a titled carousel view or a friendly `.bmsse-empty-card` callout alongside a hidden carousel. */
export const renderListOrEmpty = (viewHost: HTMLElement, title: string, subtitle: string, emptyHtml: string, items: CarouselCardItem[]): void => {
  renderPanelHeader(viewHost, title, subtitle);
  if (items.length === 0) mountEl(viewHost, 'div', { className: 'bmsse-empty-card', innerHTML: emptyHtml });
  mountEl(viewHost, 'sbc-carousel', { titleText: `${title} (${items.length})`, items, ...(items.length === 0 ? { hidden: true } : {}) });
};

/** Mounts an `<sbc-compliance-gate>` element with the supplied gate configuration. */
export const mountGate = (h: HTMLElement, config: SbcComplianceGate['config']): void => { mountEl(h, 'sbc-compliance-gate', { config }); };

/** Mounts an `<sbc-account-migration>` element in `migrate` or `soft-register` mode. */
export const mountAcc = (h: HTMLElement, mode: 'migrate' | 'soft-register'): void => { mountEl(h, 'sbc-account-migration', { mode }); };

/** Mounts a mode-attributed auth or onboarding element. */
export const mountMode = (h: HTMLElement, tag: 'sbc-auth-gate' | 'sbc-onboarding-splash', mode: string): void => {
  mountEl(h, tag, (e) => e.setAttribute('mode', mode));
};

/** Normalizes an unknown item record into an `EndSlateItem` or null. */
export const toEndSlateItem = (raw: unknown): EndSlateItem | null => {
  const id = readOptString(raw, 'id');
  if (!id || !isRecord(raw)) return null;
  return { id, title: readOptString(raw, 'title') ?? id, ...pickStrings(raw, ['kind', 'rating', 'durationLabel', 'posterUrl', 'backdropUrl']) };
};

/** Filters and normalizes raw profile records into strict `ProfileRecord` entries. */
export const toProfileRecords = (items: ReadonlyArray<Record<string, unknown>>): ProfileRecord[] =>
  items.flatMap((x) => typeof x['id'] === 'string' && typeof x['name'] === 'string' ? [{ ...x, id: x['id'], name: x['name'] }] : []);

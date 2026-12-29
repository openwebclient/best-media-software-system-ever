import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import type { RouteState } from '@build-once-spa/client-router';
import { mountSharedEl, renderSharedPanelHeader } from '@openwebclient/app-kit/views';
import { resolveSeedArtworkFile } from '@openwebclient/backend-mock';
import type { ProfileRecord } from '@openwebclient/data-types';
import type { SbcComplianceGate } from '@openwebclient/ui-account';
import type { CarouselCardItem } from '@openwebclient/ui-catalog';
import type { EndSlateItem } from '@openwebclient/ui-player-chrome';
import { SBC_TAGS } from '@openwebclient/ui-tokens/tags';
import type { ComposerApp, ComposerState, PlayerMountContext } from '#types';
import { isRecord, pickStrings, readOptString } from '#utils';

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
): HTMLElementTagNameMap[K] => mountSharedEl<HTMLElementTagNameMap[K]>(viewHost, tag, init);

/** Resolves studio-grade raster artwork for built-in seed catalog items while preserving live server URLs. */
export const resolveCatalogArtworkUrl = (id: string, rawUrl: unknown, artSlug?: unknown): string | undefined => {
  if (typeof rawUrl === 'string' && /^https?:\/\//i.test(rawUrl)) return rawUrl;
  const file = resolveSeedArtworkFile(id, artSlug);
  if (file) return typeof window !== 'undefined' ? resolveStaticAssetUrl(file) : `./${file}`;
  return typeof rawUrl === 'string' ? rawUrl : undefined;
};

/** Enriches a catalog card item with resolved studio key-art URLs when using built-in seed data. */
export const enrichCarouselCardArtwork = (item: CarouselCardItem): CarouselCardItem => {
  const artSlug: unknown = Reflect.get(item, 'artSlug');
  const r = resolveCatalogArtworkUrl(String(item.id ?? ''), item.backdropUrl ?? item.posterUrl, artSlug);
  return r ? { ...item, posterUrl: r, backdropUrl: r } : item;
};

/** Appends a Workbench-parity `.bmsse-panel-header` (`<h1>` + `<p>`) to a view container. */
export const renderPanelHeader = (host: HTMLElement, title: string, subtitle: string): HTMLElement =>
  renderSharedPanelHeader(host, title, subtitle, 'bmsse-panel-header');

/** Renders a titled carousel view or a friendly `.bmsse-empty-card` callout alongside a hidden carousel. */
export const renderListOrEmpty = (viewHost: HTMLElement, title: string, subtitle: string, emptyHtml: string, items: CarouselCardItem[]): void => {
  renderPanelHeader(viewHost, title, subtitle);
  if (items.length === 0) mountEl(viewHost, 'div', { className: 'bmsse-empty-card', innerHTML: emptyHtml });
  mountEl(viewHost, SBC_TAGS.CAROUSEL, { titleText: `${title} (${items.length})`, items, ...(items.length === 0 ? { hidden: true } : {}) });
};

/** Mounts an `<sbc-compliance-gate>` element with the supplied gate configuration. */
export const mountGate = (h: HTMLElement, config: SbcComplianceGate['config']): void => { mountEl(h, SBC_TAGS.COMPLIANCE_GATE, { config }); };

/** Mounts an `<sbc-account-migration>` element in `migrate` or `soft-register` mode. */
export const mountAcc = (h: HTMLElement, mode: 'migrate' | 'soft-register'): void => { mountEl(h, SBC_TAGS.ACCOUNT_MIGRATION, { mode }); };

/** Mounts a mode-attributed auth or onboarding element. */
export const mountMode = (h: HTMLElement, tag: typeof SBC_TAGS.AUTH_GATE | typeof SBC_TAGS.ONBOARDING_SPLASH, mode: string): void => {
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

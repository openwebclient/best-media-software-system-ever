import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import type { CarouselCardItem } from 'shared-browser-client-components';

const SEED_ARTWORK_BY_ID: Readonly<Record<string, string>> = Object.freeze({
  'feature-001': 'sintel',
  'series-002': 'fleischer',
  'music-003': 'concert',
  'doc-004': 'boxing',
  'doc-005': 'boxing',
  'combat-006': 'arena',
  'scifi-001': 'scifi',
  'scifi-007': 'cyberpunk',
  'scifi-008': 'cosmos',
  'anime-009': 'clockwork',
  'anime-010': 'forest',
  'doc-011': 'cosmos',
});

const KNOWN_ART_SLUGS = new Set([
  'sintel', 'fleischer', 'boxing', 'scifi', 'clockwork', 'forest',
  'noir', 'cosmos', 'cyberpunk', 'concert', 'nature', 'arena',
]);

/** Creates a custom element, optionally configures it, appends it to `viewHost`, and returns it. */
export function mountEl<T extends HTMLElement>(
  viewHost: HTMLElement,
  tag: string,
  init?: (el: T) => void,
): T {
  const el = document.createElement(tag) as T;
  init?.(el);
  viewHost.appendChild(el);
  return el;
}

/** Resolves studio-grade raster artwork for built-in seed catalog items while preserving live server URLs. */
export function resolveCatalogArtworkUrl(
  id: string,
  rawUrl: unknown,
  artSlug?: unknown,
): string | undefined {
  if (typeof rawUrl === 'string' && /^https?:\/\//i.test(rawUrl)) return rawUrl;

  const slug =
    (typeof artSlug === 'string' && KNOWN_ART_SLUGS.has(artSlug) ? artSlug : null) ??
    SEED_ARTWORK_BY_ID[id] ??
    null;

  if (slug) {
    const rel = `artwork/${slug}.jpg`;
    return typeof window !== 'undefined' ? resolveStaticAssetUrl(rel) : `./${rel}`;
  }

  return typeof rawUrl === 'string' ? rawUrl : undefined;
}

/** Enriches a catalog card item with resolved studio key-art URLs when using built-in seed data. */
export function enrichCarouselCardArtwork(item: CarouselCardItem): CarouselCardItem {
  const resolved = resolveCatalogArtworkUrl(
    String(item.id ?? ''),
    item.backdropUrl ?? item.posterUrl,
    (item as Record<string, unknown>)['artSlug'],
  );

  return resolved ? { ...item, posterUrl: resolved, backdropUrl: resolved } : item;
}

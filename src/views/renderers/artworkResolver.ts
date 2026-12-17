import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import type { CarouselCardItem } from 'shared-browser-client-components';

const SEED_ARTWORK_BY_ID: Readonly<Record<string, string>> = Object.freeze({
  'feature-001': 'artwork/sintel.jpg',
  'series-002': 'artwork/fleischer.jpg',
  'music-003': 'artwork/concert.jpg',
  'doc-004': 'artwork/boxing.jpg',
  'doc-005': 'artwork/boxing.jpg',
  'combat-006': 'artwork/arena.jpg',
  'scifi-007': 'artwork/cyberpunk.jpg',
  'scifi-008': 'artwork/cosmos.jpg',
  'anime-009': 'artwork/clockwork.jpg',
  'anime-010': 'artwork/forest.jpg',
  'doc-011': 'artwork/cosmos.jpg',
});

const KNOWN_ART_SLUGS = new Set([
  'sintel', 'fleischer', 'boxing', 'scifi', 'clockwork', 'forest',
  'noir', 'cosmos', 'cyberpunk', 'concert', 'nature', 'arena',
]);

/** Resolves studio-grade raster artwork for built-in seed catalog items while preserving live server URLs. */
export function resolveCatalogArtworkUrl(
  id: string,
  rawUrl: unknown,
  artSlug?: unknown,
): string | undefined {
  if (typeof rawUrl === 'string' && /^https?:\/\//i.test(rawUrl)) {
    return rawUrl;
  }

  const slugPath = typeof artSlug === 'string' && KNOWN_ART_SLUGS.has(artSlug) ? `artwork/${artSlug}.jpg` : null;
  const assetRelPath = slugPath ?? SEED_ARTWORK_BY_ID[id] ?? null;
  if (assetRelPath) {
    return typeof window !== 'undefined' ? resolveStaticAssetUrl(assetRelPath) : `./${assetRelPath}`;
  }

  return typeof rawUrl === 'string' ? rawUrl : undefined;
}

/** Enriches a catalog card item with resolved studio key-art URLs when using built-in seed data. */
export function enrichCarouselCardArtwork(item: CarouselCardItem): CarouselCardItem {
  const id = String(item.id ?? '');
  const slug = (item as Record<string, unknown>)['artSlug'];
  const resolved = resolveCatalogArtworkUrl(id, item.backdropUrl ?? item.posterUrl, slug);
  if (!resolved) {
    return item;
  }

  return {
    ...item,
    posterUrl: resolved,
    backdropUrl: resolved,
  };
}

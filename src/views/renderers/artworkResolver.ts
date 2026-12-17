import { resolveStaticAssetUrl } from '@build-once-spa/runtime-base-path';
import type { CarouselCardItem } from 'shared-browser-client-components';

const SEED_ARTWORK_BY_ID: Readonly<Record<string, string>> = Object.freeze({
  'feature-001': 'artwork/sintel.jpg',
  'series-002': 'artwork/fleischer.jpg',
  'music-003': 'artwork/scifi.jpg',
  'doc-004': 'artwork/boxing.jpg',
  'doc-005': 'artwork/boxing.jpg',
  'doc-006': 'artwork/boxing.jpg',
  'feature-007': 'artwork/scifi.jpg',
  'doc-008': 'artwork/scifi.jpg',
  'anime-009': 'artwork/clockwork.jpg',
  'anime-010': 'artwork/forest.jpg',
  'doc-011': 'artwork/clockwork.jpg',
});

/** Resolves studio-grade raster artwork for built-in seed catalog items while preserving live server URLs. */
export function resolveCatalogArtworkUrl(id: string, rawUrl: unknown): string | undefined {
  if (typeof rawUrl === 'string' && /^https?:\/\//i.test(rawUrl)) {
    return rawUrl;
  }

  const assetRelPath = SEED_ARTWORK_BY_ID[id];
  if (assetRelPath) {
    return typeof window !== 'undefined' ? resolveStaticAssetUrl(assetRelPath) : `./${assetRelPath}`;
  }

  return typeof rawUrl === 'string' ? rawUrl : undefined;
}

/** Enriches a catalog card item with resolved studio key-art URLs when using built-in seed data. */
export function enrichCarouselCardArtwork(item: CarouselCardItem): CarouselCardItem {
  const id = String(item.id ?? '');
  const resolved = resolveCatalogArtworkUrl(id, item.backdropUrl ?? item.posterUrl);
  if (!resolved) {
    return item;
  }

  return {
    ...item,
    posterUrl: resolved,
    backdropUrl: resolved,
  };
}

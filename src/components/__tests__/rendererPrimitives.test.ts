import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { enrichCarouselCardArtwork, resolveCatalogArtworkUrl } from '../rendererPrimitives.ts';

describe('rendererPrimitives unit tests', () => {
  it('should preserve absolute HTTP artwork URLs and map known seed slugs to ./artwork/', () => {
    assert.equal(resolveCatalogArtworkUrl('feature-001', 'https://cdn.example.com/a.jpg'), 'https://cdn.example.com/a.jpg');
    assert.equal(resolveCatalogArtworkUrl('feature-001', ''), './artwork/sintel.jpg');
    assert.equal(resolveCatalogArtworkUrl('custom-1', undefined, 'cyberpunk'), './artwork/cyberpunk.jpg');
  });

  it('should enrich carousel card items with resolved posterUrl and backdropUrl', () => {
    const card = enrichCarouselCardArtwork({ id: 'anime-009', title: 'Clockwork' });
    assert.equal(card.posterUrl, './artwork/clockwork.jpg');
    assert.equal(card.backdropUrl, './artwork/clockwork.jpg');
  });
});

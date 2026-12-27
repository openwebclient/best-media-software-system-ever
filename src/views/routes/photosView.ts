import { mountEl, resolveCatalogArtworkUrl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/photos` gallery viewer populated with studio key-frame stills. */
export function renderPhotosView({ viewHost }: ViewRendererContext): void {
  mountEl(viewHost, 'sbc-photo-viewer', {
    photos: ([
      ['photo-1', 'Sintel — Key Frame Still', 'feature-001'],
      ['photo-2', 'Tears of Steel — Production Frame', 'scifi-001'],
    ] as const).map(([id, title, k]) => ({ id, title, url: resolveCatalogArtworkUrl(k, '') || '', resolution: '3840x2160' })),
  });
}

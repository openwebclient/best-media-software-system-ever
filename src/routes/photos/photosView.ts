import { mountEl, resolveCatalogArtworkUrl, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/photos` gallery viewer populated with studio key-frame stills. */
export const renderPhotosView = ({ viewHost }: ViewRendererContext): void => {
  mountEl(viewHost, 'sbc-photo-viewer', {
    photos: ([
      ['photo-1', 'Sintel — Key Frame Still', 'feature-001'],
      ['photo-2', 'Tears of Steel — Production Frame', 'scifi-001'],
    ] as const).map(([id, title, k]) => ({ id, title, url: resolveCatalogArtworkUrl(k, '') || '', resolution: '3840x2160' })),
  });
};

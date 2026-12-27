export { VIEW_RENDERERS } from '#src/routes';
export { canAutoplayHeroPreview, type HeroPreviewGateInput } from '../routes/homeView.ts';
export { enrichCarouselCardArtwork, mountEl, resolveCatalogArtworkUrl, type ViewRendererContext } from './rendererPrimitives.ts';
export type ViewRendererFn = (ctx: import('./rendererPrimitives.ts').ViewRendererContext) => void;

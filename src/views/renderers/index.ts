import { CATALOG_VIEW_RENDERERS, type ViewRendererContext } from './catalogViews.ts';
import { CONSUMER_AND_LIFECYCLE_RENDERERS } from './consumerAndLifecycleViews.ts';
import { ECOSYSTEM_VIEW_RENDERERS } from './ecosystemViews.ts';
import { JELLYFIN_VIEW_RENDERERS } from './jellyfinViews.ts';

export { enrichCarouselCardArtwork, resolveCatalogArtworkUrl } from './artworkResolver.ts';
export type ViewRendererFn = (ctx: ViewRendererContext) => void;

/** Registry mapping router view identifiers to their zero-framework Custom Element renderers. */
export const VIEW_RENDERERS: Readonly<Record<string, ViewRendererFn>> = Object.freeze({
  ...CATALOG_VIEW_RENDERERS,
  ...ECOSYSTEM_VIEW_RENDERERS,
  ...JELLYFIN_VIEW_RENDERERS,
  ...CONSUMER_AND_LIFECYCLE_RENDERERS,
});

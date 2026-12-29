import type { RouteDefinition } from '@build-once-spa/client-router';
import {
  ALL_APP_ROUTES,
  APP_PATHS,
  APP_ROUTE_MANIFEST,
  APP_VIEW_ID,
  CORE_APP_ROUTES,
  EXTENDED_APP_ROUTES,
  extendAppRoutes,
  type AppRouteMeta,
  type AppViewId,
} from '@openwebclient/app-kit/routing';

export {
  ALL_APP_ROUTES,
  APP_PATHS,
  APP_ROUTE_MANIFEST,
  APP_VIEW_ID,
  CORE_APP_ROUTES,
  EXTENDED_APP_ROUTES,
  extendAppRoutes,
  type AppRouteMeta,
  type AppViewId,
};

/** Canonical zero-framework view identifier union mapped 1:1 to `APP_ROUTE_MANIFEST`. */
export type ComposerViewId = AppViewId;

/** Metadata-only route entry binding a URL pattern to its view ID without eagerly importing view code. */
export type ComposerRouteMeta = AppRouteMeta<ComposerViewId> & RouteDefinition;

/** Static-free route metadata table consumed by code-split browser entry bundles. */
export const APP_ROUTE_METADATA: ReadonlyArray<ComposerRouteMeta> = extendAppRoutes(
  [{ path: '*', view: APP_VIEW_ID.ERROR }],
  ALL_APP_ROUTES,
) as ReadonlyArray<ComposerRouteMeta>;

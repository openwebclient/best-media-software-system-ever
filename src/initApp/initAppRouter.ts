import {
  createClientRouter,
  type CreateClientRouterOptions,
  type EventBus,
  type RouteDefinition,
} from 'shared-browser-client-components';
import { APP_ROUTES } from '../routes.ts';

/** Boot-stage options for initializing the client-side route table and runtime history adapter. */
export interface InitAppRouterOptions {
  eventBus?: EventBus | null;
  runtimeGlobal?: CreateClientRouterOptions['runtimeGlobal'];
  routes?: ReadonlyArray<RouteDefinition>;
}

export function initAppRouter({
  eventBus,
  runtimeGlobal,
  routes = APP_ROUTES,
}: InitAppRouterOptions = {}) {
  return createClientRouter({ routes, eventBus, runtimeGlobal });
}

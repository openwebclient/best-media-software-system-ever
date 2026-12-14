import { createClientRouter } from 'shared-browser-client-components';
import { APP_ROUTES } from '../routes.js';

/**
 * Stage 4 Gate: Creates subpath-aware router delegating directly to
 * `@build-once-spa/runtime-base-path` (RFC-001 §9.1 & §9.3).
 */
export function initAppRouter({ eventBus, runtimeGlobal, routes = APP_ROUTES }) {
  return createClientRouter({ routes, eventBus, runtimeGlobal });
}

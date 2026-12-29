import { createComposerApp, type CreateMediaAppOptions } from './createComposerApp.ts';
import { registerEagerViewRenderers } from './lazyRouteLoaders.ts';
import { APP_ROUTES, VIEW_RENDERERS } from './routes.ts';
import type { ComposerApp } from '#types';

export { APP_ROUTES };
export type { CreateMediaAppOptions };

/** Creates a composer app pre-wired with eager synchronous route renderers (SSR and test suites). */
export const createMediaApp = (options: CreateMediaAppOptions = {}): ComposerApp => {
  registerEagerViewRenderers(VIEW_RENDERERS);
  return createComposerApp({
    ...options,
    routes: options.routes ?? APP_ROUTES,
  });
};

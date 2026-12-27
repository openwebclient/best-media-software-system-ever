import type { RouteDefinition } from 'shared-browser-client-components';
import { VIEW_RENDERERS } from '#src/routes';
import { teardownHostVideos, teardownPlayerContext } from './playerViewHelpers.ts';
import type { ViewRendererContext } from './renderers/rendererPrimitives.ts';
import { renderErrorView } from './routes/errorView.ts';
import { renderPlayerView } from './routes/playerView.ts';
import type { RenderActiveViewArgs } from './types/index.ts';

export type { PlayerMountContext, RenderActiveViewArgs } from './types/index.ts';
export { teardownHostVideos, teardownPlayerContext } from './playerViewHelpers.ts';

const REUSABLE_VIEWS: Readonly<Record<string, string>> = {
  search: 'sbc-search-view', comics: 'sbc-book-reader', 'live-tv': 'sbc-live-tv-guide',
};

function hasRouteRender(matched: RouteDefinition | null | undefined): matched is RouteDefinition & { render: (ctx: ViewRendererContext) => void } {
  return Boolean(matched && typeof matched['render'] === 'function');
}

/** Renders the active composer route view into viewHost; returns true when new view DOM was mounted. */
export function renderActiveView({ app, view, route, state, viewHost, playerContext }: RenderActiveViewArgs): boolean {
  if (view === 'player') return renderPlayerView({ app, view, route, state, viewHost, playerContext });
  if (playerContext.el) teardownPlayerContext(playerContext, app);

  const reusableTag = REUSABLE_VIEWS[view] ?? null;
  if (reusableTag && viewHost.getAttribute?.('data-mounted-view') === view && viewHost.querySelector?.(reusableTag)) {
    if (view === 'search') {
      const searchEl = viewHost.querySelector(reusableTag);
      if (searchEl && 'results' in searchEl) Reflect.set(searchEl, 'results', Array.isArray(state.catalog?.searchResults) ? state.catalog.searchResults : []);
    }
    return false;
  }

  teardownHostVideos(viewHost);
  viewHost.innerHTML = '';
  viewHost.setAttribute?.('data-mounted-view', view);

  const renderer = hasRouteRender(route.matched) ? route.matched.render : (VIEW_RENDERERS[view] ?? renderErrorView);
  renderer({ app, view, route, state, viewHost });
  return true;
}

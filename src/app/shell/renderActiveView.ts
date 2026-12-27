import type { RouteDefinition } from '@build-once-spa/client-router';
import { VIEW_RENDERERS } from '#app/routes';
import { teardownHostVideos, teardownPlayerContext } from '../../features/playback/index.ts';
import type { ViewRendererContext } from '../../components/index.ts';
import { renderErrorView } from '../../routes/error/index.ts';
import { renderPlayerView } from '../../routes/player/index.ts';
import type { RenderActiveViewArgs } from '#types';

export type { PlayerMountContext, RenderActiveViewArgs } from '#types';
export { teardownHostVideos, teardownPlayerContext } from '../../features/playback/index.ts';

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

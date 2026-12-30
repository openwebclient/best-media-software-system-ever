import type { RouteDefinition } from '@build-once-spa/client-router';
import { teardownHostVideos, teardownPlayerContext } from '../../features/playback/index.ts';
import type { ViewRendererContext } from '../../components/index.ts';
import { renderErrorView } from '../../routes/error/index.ts';
import { areComposerComponentsLoadedForView, ensureComposerComponentsForView } from '../lazyComponentGroups.ts';
import { getCachedViewRenderer, loadViewRenderer } from '../composerRoutes.ts';
import type { RenderActiveViewArgs } from '#types';

export type { PlayerMountContext, RenderActiveViewArgs } from '#types';
export { teardownHostVideos, teardownPlayerContext } from '../../features/playback/index.ts';

const REUSABLE_VIEWS: Readonly<Record<string, string>> = {
  search: 'sbc-search-view', comics: 'sbc-book-reader', 'live-tv': 'sbc-live-tv-guide',
};

const renderSeqByHost = new WeakMap<object, number>();

const hasRouteRender = (m: RouteDefinition | null | undefined): m is RouteDefinition & { render: (ctx: ViewRendererContext) => void } =>
  Boolean(m && typeof m['render'] === 'function');

const nextHostSequence = (viewHost: HTMLElement): number => {
  const n = (renderSeqByHost.get(viewHost) ?? 0) + 1;
  renderSeqByHost.set(viewHost, n);
  return n;
};

/** Renders the active composer route view into viewHost; loads uncached lazy route chunks without stale mounts. */
export const renderActiveView = ({ app, view, route, state, viewHost, playerContext }: RenderActiveViewArgs): boolean => {
  if (view !== 'player') {
    if (playerContext.el) teardownPlayerContext(playerContext, app);
    const reusableTag = REUSABLE_VIEWS[view] ?? null;
    if (reusableTag && viewHost.getAttribute?.('data-mounted-view') === view && viewHost.querySelector?.(reusableTag)) {
      nextHostSequence(viewHost);
      if (view === 'search') {
        const searchEl = viewHost.querySelector(reusableTag);
        if (searchEl && 'results' in searchEl) Reflect.set(searchEl, 'results', Array.isArray(state.catalog?.searchResults) ? state.catalog.searchResults : []);
      }
      return false;
    }

    teardownHostVideos(viewHost);
    viewHost.innerHTML = '';
  }

  const seq = nextHostSequence(viewHost);
  const directRenderer = hasRouteRender(route.matched) ? route.matched.render : getCachedViewRenderer(view);
  const componentsReady = areComposerComponentsLoadedForView(view);
  const mountView = (fn: (ctx: ViewRendererContext) => void): void => {
    fn({ app, view, route, state, viewHost, ...(view === 'player' ? { playerContext } : {}) });
  };
  viewHost.setAttribute?.('data-mounted-view', view);
  if (directRenderer && componentsReady) { mountView(directRenderer); return true; }

  void Promise.all([
    directRenderer ? Promise.resolve(directRenderer) : loadViewRenderer(view),
    componentsReady ? Promise.resolve<string[]>([]) : ensureComposerComponentsForView(view),
  ])
    .then(([renderer]) => { if (renderSeqByHost.get(viewHost) === seq) mountView(renderer); })
    .catch(() => { if (renderSeqByHost.get(viewHost) === seq) renderErrorView({ app, view: 'error', route, state, viewHost }); });

  return true;
};

import type { RouteDefinition } from '@build-once-spa/client-router';
import { teardownHostVideos, teardownPlayerContext } from '../../features/playback/index.ts';
import type { ViewRendererContext } from '../../components/index.ts';
import { renderErrorView } from '../../routes/error/index.ts';
import { areComposerComponentsLoadedForView, ensureComposerComponentsForView } from '../lazyComponentGroups.ts';
import { getCachedViewRenderer, loadViewRenderer } from '../lazyRouteLoaders.ts';
import type { RenderActiveViewArgs } from '#types';

export type { PlayerMountContext, RenderActiveViewArgs } from '#types';
export { teardownHostVideos, teardownPlayerContext } from '../../features/playback/index.ts';

const REUSABLE_VIEWS: Readonly<Record<string, string>> = {
  search: 'sbc-search-view', comics: 'sbc-book-reader', 'live-tv': 'sbc-live-tv-guide',
};

const renderSeqByHost = new WeakMap<object, number>();

const hasRouteRender = (matched: RouteDefinition | null | undefined): matched is RouteDefinition & { render: (ctx: ViewRendererContext) => void } => {
  return Boolean(matched && typeof matched['render'] === 'function');
};

const nextHostSequence = (viewHost: HTMLElement): number => {
  const nextSeq = (renderSeqByHost.get(viewHost) ?? 0) + 1;
  renderSeqByHost.set(viewHost, nextSeq);
  return nextSeq;
};

/** Renders the active composer route view into viewHost; loads uncached lazy route chunks without stale mounts. */
export const renderActiveView = ({ app, view, route, state, viewHost, playerContext }: RenderActiveViewArgs): boolean => {
  if (view !== 'player' && playerContext.el) teardownPlayerContext(playerContext, app);

  if (view !== 'player') {
    const reusableTag = REUSABLE_VIEWS[view] ?? null;
    if (reusableTag && viewHost.getAttribute?.('data-mounted-view') === view && viewHost.querySelector?.(reusableTag)) {
      nextHostSequence(viewHost);
      if (view === 'search') {
        const searchEl = viewHost.querySelector(reusableTag);
        if (searchEl && 'results' in searchEl) Reflect.set(searchEl, 'results', Array.isArray(state.catalog?.searchResults) ? state.catalog.searchResults : []);
      }
      return false;
    }
  }

  const seq = nextHostSequence(viewHost);
  const directRenderer = hasRouteRender(route.matched) ? route.matched.render : getCachedViewRenderer(view);
  const componentsReady = areComposerComponentsLoadedForView(view);

  if (directRenderer && componentsReady) {
    if (view === 'player') {
      const ctxArg: ViewRendererContext = { app, view, route, state, viewHost, playerContext };
      directRenderer(ctxArg);
      return true;
    }
    teardownHostVideos(viewHost);
    viewHost.innerHTML = '';
    viewHost.setAttribute?.('data-mounted-view', view);
    directRenderer({ app, view, route, state, viewHost });
    return true;
  }

  if (view !== 'player') {
    teardownHostVideos(viewHost);
    viewHost.innerHTML = '';
  }
  viewHost.setAttribute?.('data-mounted-view', view);

  void Promise.all([
    directRenderer ? Promise.resolve(directRenderer) : loadViewRenderer(view),
    componentsReady ? Promise.resolve<string[]>([]) : ensureComposerComponentsForView(view),
  ])
    .then(([renderer]) => {
      if (renderSeqByHost.get(viewHost) !== seq) return;
      renderer({ app, view, route, state, viewHost, ...(view === 'player' ? { playerContext } : {}) });
    })
    .catch((err: unknown) => {
      if (renderSeqByHost.get(viewHost) !== seq) return;
      renderErrorView({ app, view: 'error', route, state, viewHost });
      void err;
    });

  return true;
};

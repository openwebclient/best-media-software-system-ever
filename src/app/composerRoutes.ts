import {
  ALL_ROUTE_SLICES,
  APP_VIEW_ID,
  bindRouteLoaders,
  compileRoutes,
  createTieredViewRegistry,
  defineRoute,
  isAppViewId,
  type AppRouteMeta,
  type AppViewId,
  type BoundRoute,
  type CompiledRoute,
  type TieredViewRegistry,
} from '@openwebclient/app-kit/routing';
import type { ViewRendererContext } from '../components/index.ts';
import { areComposerComponentsLoadedForView, ensureComposerComponentsForView } from './lazyComponentGroups.ts';

export { APP_VIEW_ID, type AppRouteMeta, type AppViewId, type BoundRoute, type CompiledRoute };

import type { RouteDefinition } from '@build-once-spa/client-router';
/** Canonical zero-framework view identifier union mapped 1:1 to `APP_ROUTE_MANIFEST`. */
export type ComposerViewId = AppViewId;
/** Metadata-only route entry binding a URL pattern to its view ID without eagerly importing view code. */
export type ComposerRouteMeta = CompiledRoute<ComposerViewId> & RouteDefinition;
/** Synchronous route view render function resolved from eager or lazy chunks. */
export type ComposerViewRenderer = (ctx: ViewRendererContext) => void;

const COMPOSER_ROUTE_SLICES = [
  ...ALL_ROUTE_SLICES,
  defineRoute({ ...ALL_ROUTE_SLICES[38], paths: ['*'] }),
];

/** Tiered lazy view registry enforcing compile-time exhaustiveness across all 39 views. */
export const composerViewRegistry: TieredViewRegistry<ViewRendererContext> = createTieredViewRegistry<ViewRendererContext>({
  core: {
    [APP_VIEW_ID.HOME]: async () => (await import('../routes/home/index.ts')).renderHomeView,
    [APP_VIEW_ID.BROWSE]: async () => (await import('../routes/browse/index.ts')).renderBrowseView,
    [APP_VIEW_ID.LIBRARY]: async () => (await import('../routes/library/index.ts')).renderLibraryView,
    [APP_VIEW_ID.DETAILS]: async () => (await import('../routes/details/index.ts')).renderDetailsView,
    [APP_VIEW_ID.PLAYER]: async () => {
      const fn = (await import('../routes/player/index.ts')).renderPlayerView;
      return (ctx) => { void fn(ctx); };
    },
    [APP_VIEW_ID.LIVE_TV]: async () => (await import('../routes/live-tv/index.ts')).renderLiveTvView,
    [APP_VIEW_ID.COMICS]: async () => (await import('../routes/comics/index.ts')).renderComicsView,
    [APP_VIEW_ID.READER]: async () => (await import('../routes/reader/index.ts')).renderReaderView,
    [APP_VIEW_ID.WATCHLIST]: async () => (await import('../routes/watchlist/index.ts')).renderWatchlistView,
    [APP_VIEW_ID.OPEN_MEDIA]: async () => (await import('../routes/open-media/index.ts')).renderOpenMediaView,
    [APP_VIEW_ID.SEARCH]: async () => (await import('../routes/search/index.ts')).renderSearchView,
    [APP_VIEW_ID.PROFILES]: async () => (await import('../routes/profiles/index.ts')).renderProfilesView,
    [APP_VIEW_ID.SETTINGS]: async () => (await import('../routes/settings/index.ts')).renderSettingsView,
  },
  loadExtended: async () => ({
    [APP_VIEW_ID.LIBRARIES]: async () => (await import('../routes/libraries/index.ts')).renderLibrariesView,
    [APP_VIEW_ID.MUSIC]: async () => (await import('../routes/music/index.ts')).renderMusicView,
    [APP_VIEW_ID.PHOTOS]: async () => (await import('../routes/photos/index.ts')).renderPhotosView,
    [APP_VIEW_ID.DOWNLOADS]: async () => (await import('../routes/downloads/index.ts')).renderDownloadsView,
    [APP_VIEW_ID.HISTORY]: async () => (await import('../routes/history/index.ts')).renderHistoryView,
    [APP_VIEW_ID.LISTS]: async () => (await import('../routes/lists/index.ts')).renderListsView,
    [APP_VIEW_ID.CALENDAR]: async () => (await import('../routes/calendar/index.ts')).renderCalendarView,
    [APP_VIEW_ID.CAST]: async () => (await import('../routes/cast/index.ts')).renderCastView,
    [APP_VIEW_ID.COMMUNITY]: async () => (await import('../routes/community/index.ts')).renderCommunityView,
    [APP_VIEW_ID.SYNCPLAY]: async () => (await import('../routes/syncplay/index.ts')).renderSyncplayView,
    [APP_VIEW_ID.LIVE_COUNTDOWN]: async () => (await import('../routes/live-countdown/index.ts')).renderLiveCountdownView,
    [APP_VIEW_ID.END_SLATE]: async () => (await import('../routes/end-slate/index.ts')).renderEndSlateView,
    [APP_VIEW_ID.AUTH]: async () => (await import('../routes/auth/index.ts')).renderAuthView,
    [APP_VIEW_ID.PROFILE_CUSTOMIZE]: async () => (await import('../routes/profile-customize/index.ts')).renderProfileCustomizeView,
    [APP_VIEW_ID.PLANS]: async () => (await import('../routes/plans/index.ts')).renderPlansView,
    [APP_VIEW_ID.ONBOARDING]: async () => (await import('../routes/onboarding/index.ts')).renderOnboardingView,
    [APP_VIEW_ID.MIGRATION]: async () => (await import('../routes/migration/index.ts')).renderMigrationView,
    [APP_VIEW_ID.SOFT_REGISTER]: async () => (await import('../routes/soft-register/index.ts')).renderSoftRegisterView,
    [APP_VIEW_ID.TOS]: async () => (await import('../routes/tos/index.ts')).renderTosView,
    [APP_VIEW_ID.SERVERS]: async () => (await import('../routes/servers/index.ts')).renderServersView,
    [APP_VIEW_ID.ADMIN]: async () => (await import('../routes/admin/index.ts')).renderAdminView,
    [APP_VIEW_ID.WIZARD]: async () => (await import('../routes/wizard/index.ts')).renderWizardView,
    [APP_VIEW_ID.METADATA]: async () => (await import('../routes/metadata/index.ts')).renderMetadataView,
    [APP_VIEW_ID.FORCE_UPDATE]: async () => (await import('../routes/force-update/index.ts')).renderForceUpdateView,
    [APP_VIEW_ID.SESSION_EXPIRED]: async () => (await import('../routes/session-expired/index.ts')).renderSessionExpiredView,
    [APP_VIEW_ID.ERROR]: async () => (await import('../routes/error/index.ts')).renderErrorView,
  }),
});

/** Compiled route table with bound lazy view loaders for 1-hop `matched.loadView()` resolution. */
type ViewEntry = { mount(host: HTMLElement, ctx: ViewRendererContext): void | Promise<void> };
const wrapEntry = (v: ComposerViewId, entry: ViewEntry): ViewEntry =>
  v === APP_VIEW_ID.PLAYER
    ? entry
    : {
        mount: (host, ctx) => {
          host.innerHTML = '';
          return entry.mount(host, ctx);
        },
      };
const resolveEntry = (v: ComposerViewId, entry: ViewEntry | null): ViewEntry | null => (entry ? wrapEntry(v, entry) : null);
const eagerOr = (v: ComposerViewId) => (eagerOverrides[v] ? { mount: (_h: HTMLElement, ctx: ViewRendererContext) => { eagerOverrides[v]?.(ctx); } } : null);
export const COMPOSER_ROUTES: ReadonlyArray<BoundRoute<ViewRendererContext, ComposerViewId>> = bindRouteLoaders(
  compileRoutes(COMPOSER_ROUTE_SLICES),
  {
    ...composerViewRegistry,
    getCached: (v) => resolveEntry(v, eagerOr(v) ?? composerViewRegistry.getCached(v)),
    load: async (v) => wrapEntry(v, eagerOr(v) ?? (await composerViewRegistry.load(v))),
  },
  {
    ensureComponentsForView: ensureComposerComponentsForView,
    areComponentsLoadedForView: areComposerComponentsLoadedForView,
  },
);

/** Backwards-compatible metadata view of `COMPOSER_ROUTES`. */
export const APP_ROUTE_METADATA: ReadonlyArray<ComposerRouteMeta> = COMPOSER_ROUTES.map((r) => ({ ...r }));

/** Asserts that every route's `view` is covered by `composerViewRegistry` (and optionally all `APP_VIEW_ID`s). */
export const assertRoutesCoveredByRegistry = (
  routes: ReadonlyArray<{ readonly view?: string }> = APP_ROUTE_METADATA,
  requireComplete = false,
): void => {
  if (routes.some((r) => !r.view || !isAppViewId(r.view)) || (requireComplete && new Set(routes.map((r) => r.view)).size < ALL_ROUTE_SLICES.length)) {
    throw new Error('Invalid routes');
  }
};

let eagerOverrides: Record<string, ComposerViewRenderer> = {};

/** Pre-registers synchronously imported view renderers (e.g., unit tests or SSR). */
export const registerEagerViewRenderers = (renderers: Readonly<Record<string, ComposerViewRenderer>>): void => {
  Object.assign(eagerOverrides, renderers);
};

const toRenderer = (entry: { mount(host: HTMLElement, ctx: ViewRendererContext): void | Promise<void> }): ComposerViewRenderer =>
  (ctx) => { void entry.mount(ctx.viewHost, ctx); };

/** Returns a cached view renderer if loaded synchronously or via `composerViewRegistry`. */
export const getCachedViewRenderer = (view: ComposerViewId | string): ComposerViewRenderer | null => {
  if (!isAppViewId(view)) throw new Error('Unknown view');
  const entry = composerViewRegistry.getCached(view);
  return eagerOverrides[view] ?? (entry ? toRenderer(entry) : null);
};

/** Loads, caches, and deduplicates in-flight chunk imports for a composer view identifier. */
export const loadViewRenderer = async (view: ComposerViewId | string): Promise<ComposerViewRenderer> => {
  if (!isAppViewId(view)) throw new Error('Unknown view');
  return eagerOverrides[view] ?? toRenderer(await composerViewRegistry.load(view));
};

/** Clears cached lazy-loaded view renderers (intended strictly for unit test isolation). */
export const clearViewRendererCacheForTests = (): void => {
  eagerOverrides = {};
};

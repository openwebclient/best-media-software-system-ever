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
import { renderErrorView } from '../routes/error/index.ts';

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
    home: async () => (await import('../routes/home/index.ts')).renderHomeView,
    browse: async () => (await import('../routes/browse/index.ts')).renderBrowseView,
    library: async () => (await import('../routes/library/index.ts')).renderLibraryView,
    details: async () => (await import('../routes/details/index.ts')).renderDetailsView,
    player: async () => {
      const fn = (await import('../routes/player/index.ts')).renderPlayerView;
      return (ctx) => { void fn(ctx); };
    },
    'live-tv': async () => (await import('../routes/live-tv/index.ts')).renderLiveTvView,
    comics: async () => (await import('../routes/comics/index.ts')).renderComicsView,
    reader: async () => (await import('../routes/reader/index.ts')).renderReaderView,
    watchlist: async () => (await import('../routes/watchlist/index.ts')).renderWatchlistView,
    'open-media': async () => (await import('../routes/open-media/index.ts')).renderOpenMediaView,
    search: async () => (await import('../routes/search/index.ts')).renderSearchView,
    profiles: async () => (await import('../routes/profiles/index.ts')).renderProfilesView,
    settings: async () => (await import('../routes/settings/index.ts')).renderSettingsView,
  },
  loadExtended: async () => ({
    libraries: async () => (await import('../routes/libraries/index.ts')).renderLibrariesView,
    music: async () => (await import('../routes/music/index.ts')).renderMusicView,
    photos: async () => (await import('../routes/photos/index.ts')).renderPhotosView,
    downloads: async () => (await import('../routes/downloads/index.ts')).renderDownloadsView,
    history: async () => (await import('../routes/history/index.ts')).renderHistoryView,
    lists: async () => (await import('../routes/lists/index.ts')).renderListsView,
    calendar: async () => (await import('../routes/calendar/index.ts')).renderCalendarView,
    cast: async () => (await import('../routes/cast/index.ts')).renderCastView,
    community: async () => (await import('../routes/community/index.ts')).renderCommunityView,
    syncplay: async () => (await import('../routes/syncplay/index.ts')).renderSyncplayView,
    'live-countdown': async () => (await import('../routes/live-countdown/index.ts')).renderLiveCountdownView,
    'end-slate': async () => (await import('../routes/end-slate/index.ts')).renderEndSlateView,
    auth: async () => (await import('../routes/auth/index.ts')).renderAuthView,
    'profile-customize': async () => (await import('../routes/profile-customize/index.ts')).renderProfileCustomizeView,
    plans: async () => (await import('../routes/plans/index.ts')).renderPlansView,
    onboarding: async () => (await import('../routes/onboarding/index.ts')).renderOnboardingView,
    migration: async () => (await import('../routes/migration/index.ts')).renderMigrationView,
    'soft-register': async () => (await import('../routes/soft-register/index.ts')).renderSoftRegisterView,
    tos: async () => (await import('../routes/tos/index.ts')).renderTosView,
    servers: async () => (await import('../routes/servers/index.ts')).renderServersView,
    admin: async () => (await import('../routes/admin/index.ts')).renderAdminView,
    wizard: async () => (await import('../routes/wizard/index.ts')).renderWizardView,
    metadata: async () => (await import('../routes/metadata/index.ts')).renderMetadataView,
    'force-update': async () => (await import('../routes/force-update/index.ts')).renderForceUpdateView,
    'session-expired': async () => (await import('../routes/session-expired/index.ts')).renderSessionExpiredView,
    error: async () => renderErrorView,
  }),
});

/** Compiled route table with bound lazy view loaders for 1-hop `matched.loadView()` resolution. */
export const COMPOSER_ROUTES: ReadonlyArray<BoundRoute<ViewRendererContext, ComposerViewId>> = bindRouteLoaders(
  compileRoutes(COMPOSER_ROUTE_SLICES),
  composerViewRegistry,
);

/** Backwards-compatible metadata view of `COMPOSER_ROUTES`. */
export const APP_ROUTE_METADATA: ReadonlyArray<ComposerRouteMeta> = COMPOSER_ROUTES.map((r) => ({ ...r }));

const eagerOverrides = new Map<string, ComposerViewRenderer>();

/** Pre-registers synchronously imported view renderers (e.g., unit tests or SSR). */
export const registerEagerViewRenderers = (renderers: Readonly<Record<string, ComposerViewRenderer>>): void => {
  for (const [view, fn] of Object.entries(renderers)) eagerOverrides.set(view, fn);
};

const toRenderer = (entry: { mount(host: HTMLElement, ctx: ViewRendererContext): void | Promise<void> }): ComposerViewRenderer =>
  (ctx) => { void entry.mount(ctx.viewHost, ctx); };

/** Returns a cached view renderer if loaded synchronously or via `composerViewRegistry`. */
export const getCachedViewRenderer = (view: string): ComposerViewRenderer | null => {
  if (!isAppViewId(view)) return renderErrorView;
  const eager = eagerOverrides.get(view);
  if (eager) return eager;
  const entry = composerViewRegistry.getCached(view);
  return entry ? toRenderer(entry) : null;
};

/** Loads, caches, and deduplicates in-flight chunk imports for a composer view identifier. */
export const loadViewRenderer = async (view: string): Promise<ComposerViewRenderer> => {
  if (!isAppViewId(view)) return renderErrorView;
  return eagerOverrides.get(view) ?? toRenderer(await composerViewRegistry.load(view as AppViewId));
};

/** Clears cached lazy-loaded view renderers (intended strictly for unit test isolation). */
export const clearViewRendererCacheForTests = (): void => {
  eagerOverrides.clear();
};

import {
  APP_VIEW_ID,
  createTieredViewRegistry,
  isAppViewId,
  type AppViewId,
  type TieredViewRegistry,
} from '@openwebclient/app-kit/routing';
import type { ViewRendererContext } from '../components/index.ts';
import { renderErrorView } from '../routes/error/index.ts';
import type { ComposerViewId } from './routeTable.ts';

/** Synchronous route view render function resolved from eager or lazy chunks. */
export type ComposerViewRenderer = (ctx: ViewRendererContext) => void;
/** Dynamic `import()` factory resolving a route's renderer on demand. */
export type LazyViewLoader = () => Promise<ComposerViewRenderer>;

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
    [APP_VIEW_ID.ERROR]: async () => renderErrorView,
  }),
});

const eagerOverrides = new Map<string, ComposerViewRenderer>();

/** Pre-registers synchronously imported view renderers (e.g., unit tests or SSR). */
export const registerEagerViewRenderers = (renderers: Readonly<Record<string, ComposerViewRenderer>>): void => {
  for (const [view, fn] of Object.entries(renderers)) eagerOverrides.set(view, fn);
};

/** Returns a cached view renderer if loaded synchronously or via `composerViewRegistry`. */
export const getCachedViewRenderer = (view: string): ComposerViewRenderer | null => {
  if (!isAppViewId(view)) return renderErrorView;
  const eager = eagerOverrides.get(view);
  if (eager) return eager;
  const entry = composerViewRegistry.getCached(view);
  return entry ? (ctx) => { void entry.mount(ctx.viewHost, ctx); } : null;
};

/** Checks whether `view` belongs to the canonical `ComposerViewId` table. */
export const isKnownComposerView = (view: string): view is ComposerViewId => isAppViewId(view);

/** Loads, caches, and deduplicates in-flight chunk imports for a composer view identifier. */
export const loadViewRenderer = async (view: string): Promise<ComposerViewRenderer> => {
  if (!isAppViewId(view)) return renderErrorView;
  const eager = eagerOverrides.get(view);
  if (eager) return eager;
  const entry = await composerViewRegistry.load(view as AppViewId);
  return (ctx) => { void entry.mount(ctx.viewHost, ctx); };
};

/** Clears cached lazy-loaded view renderers (intended strictly for unit test isolation). */
export const clearViewRendererCacheForTests = (): void => {
  eagerOverrides.clear();
};

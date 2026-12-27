import type { ViewRendererContext } from '../components/index.ts';
import { renderErrorView } from '../routes/error/index.ts';
import type { ComposerViewId } from './routeTable.ts';

/** Synchronous route view render function resolved from eager or lazy chunks. */
export type ComposerViewRenderer = (ctx: ViewRendererContext) => void;
/** Dynamic `import()` factory resolving a route's renderer on demand. */
export type LazyViewLoader = () => Promise<ComposerViewRenderer>;

/** Dynamic `import()` table allowing Rolldown to emit split chunks per composer view domain. */
export const LAZY_VIEW_LOADERS: Readonly<Record<ComposerViewId, LazyViewLoader>> = Object.freeze({
  home: async () => (await import('../routes/home/index.ts')).renderHomeView,
  browse: async () => (await import('../routes/browse/index.ts')).renderBrowseView,
  libraries: async () => (await import('../routes/libraries/index.ts')).renderLibrariesView,
  library: async () => (await import('../routes/library/index.ts')).renderLibraryView,
  details: async () => (await import('../routes/details/index.ts')).renderDetailsView,
  player: async () => (await import('../routes/player/index.ts')).renderPlayerView,
  'open-media': async () => (await import('../routes/open-media/index.ts')).renderOpenMediaView,
  comics: async () => (await import('../routes/comics/index.ts')).renderComicsView,
  'live-tv': async () => (await import('../routes/live-tv/index.ts')).renderLiveTvView,
  'live-countdown': async () => (await import('../routes/live-countdown/index.ts')).renderLiveCountdownView,
  'end-slate': async () => (await import('../routes/end-slate/index.ts')).renderEndSlateView,
  search: async () => (await import('../routes/search/index.ts')).renderSearchView,
  calendar: async () => (await import('../routes/calendar/index.ts')).renderCalendarView,
  lists: async () => (await import('../routes/lists/index.ts')).renderListsView,
  watchlist: async () => (await import('../routes/watchlist/index.ts')).renderWatchlistView,
  history: async () => (await import('../routes/history/index.ts')).renderHistoryView,
  community: async () => (await import('../routes/community/index.ts')).renderCommunityView,
  syncplay: async () => (await import('../routes/syncplay/index.ts')).renderSyncplayView,
  music: async () => (await import('../routes/music/index.ts')).renderMusicView,
  photos: async () => (await import('../routes/photos/index.ts')).renderPhotosView,
  downloads: async () => (await import('../routes/downloads/index.ts')).renderDownloadsView,
  cast: async () => (await import('../routes/cast/index.ts')).renderCastView,
  profiles: async () => (await import('../routes/profiles/index.ts')).renderProfilesView,
  'profile-customize': async () => (await import('../routes/profile-customize/index.ts')).renderProfileCustomizeView,
  servers: async () => (await import('../routes/servers/index.ts')).renderServersView,
  plans: async () => (await import('../routes/plans/index.ts')).renderPlansView,
  settings: async () => (await import('../routes/settings/index.ts')).renderSettingsView,
  admin: async () => (await import('../routes/admin/index.ts')).renderAdminView,
  wizard: async () => (await import('../routes/wizard/index.ts')).renderWizardView,
  metadata: async () => (await import('../routes/metadata/index.ts')).renderMetadataView,
  auth: async () => (await import('../routes/auth/index.ts')).renderAuthView,
  migration: async () => (await import('../routes/migration/index.ts')).renderMigrationView,
  'soft-register': async () => (await import('../routes/soft-register/index.ts')).renderSoftRegisterView,
  tos: async () => (await import('../routes/tos/index.ts')).renderTosView,
  'force-update': async () => (await import('../routes/force-update/index.ts')).renderForceUpdateView,
  'session-expired': async () => (await import('../routes/session-expired/index.ts')).renderSessionExpiredView,
  onboarding: async () => (await import('../routes/onboarding/index.ts')).renderOnboardingView,
  error: async () => renderErrorView,
});

const cachedRenderers = new Map<string, ComposerViewRenderer>();
const inFlightLoads = new Map<string, Promise<ComposerViewRenderer>>();

/** Pre-registers synchronously imported view renderers (e.g., unit tests or SSR). */
export function registerEagerViewRenderers(renderers: Readonly<Record<string, ComposerViewRenderer>>): void {
  for (const [view, fn] of Object.entries(renderers)) {
    cachedRenderers.set(view, fn);
  }
}

/** Returns a cached view renderer if loaded synchronously or via a prior `loadViewRenderer` call. */
export function getCachedViewRenderer(view: string): ComposerViewRenderer | null {
  if (!(view in LAZY_VIEW_LOADERS)) return renderErrorView;
  return cachedRenderers.get(view) ?? null;
}

/** Checks whether `view` belongs to the canonical `ComposerViewId` table. */
export function isKnownComposerView(view: string): view is ComposerViewId {
  return Object.prototype.hasOwnProperty.call(LAZY_VIEW_LOADERS, view);
}

/** Loads, caches, and deduplicates in-flight chunk imports for a composer view identifier. */
export async function loadViewRenderer(
  view: string,
  loaders: Readonly<Record<string, LazyViewLoader>> = LAZY_VIEW_LOADERS,
): Promise<ComposerViewRenderer> {
  if (!Object.prototype.hasOwnProperty.call(loaders, view)) return renderErrorView;
  const cached = cachedRenderers.get(view);
  if (cached) return cached;

  const existing = inFlightLoads.get(view);
  if (existing) return existing;

  const loader = loaders[view];
  if (!loader) return renderErrorView;

  const task = loader()
    .then((fn) => {
      cachedRenderers.set(view, fn);
      inFlightLoads.delete(view);
      return fn;
    })
    .catch((err: unknown) => {
      inFlightLoads.delete(view);
      throw err;
    });
  inFlightLoads.set(view, task);
  return task;
}

/** Clears cached lazy-loaded view renderers (intended strictly for unit test isolation). */
export function clearViewRendererCacheForTests(): void {
  cachedRenderers.clear();
  inFlightLoads.clear();
}

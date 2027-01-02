import { buildAppNavItems, type AppNavItem } from '@openwebclient/app-kit/routing';
import type { I18nInstance } from '@openwebclient/core/i18n';
import type { BackendCapabilities } from '@openwebclient/data-types';

/** Asserts that every navigation item points to a concrete non-wildcard route in `routes`. */
export const assertNavItemsCoveredByRoutes = (
  navItems: ReadonlyArray<Pick<AppNavItem, 'path'>>,
  routes: ReadonlyArray<{ readonly path: string }>,
): void => {
  if (navItems.some((n) => n.path === '*' || !routes.some((r) => r.path === n.path))) throw new Error('Dead nav');
};

/**
 * Builds the capability-driven primary navigation rail based on the
 * injected `MediaBackendContract.capabilities` and active `i18n` locale.
 */
export const buildNavItems = (
  caps: Readonly<BackendCapabilities>,
  i18n: Pick<I18nInstance, 't'>,
): AppNavItem[] => buildAppNavItems({
  capabilities: caps,
  includeLibraries: true,
  includeServers: false,
  includeAuth: true,
  includeAdminOrPlans: true,
  labels: Object.fromEntries(['home', 'browse', 'libraries', 'liveTv', 'watchlist', 'search', 'settings', 'plans', 'admin'].map((k) => [k, i18n.t(`nav.${k}`)])),
});

import { buildAppNavItems, type AppNavItem } from '@openwebclient/app-kit/routing';
import type { I18nInstance } from '@openwebclient/core/i18n';
import type { BackendCapabilities } from '@openwebclient/data-types';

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
  includeServers: true,
  includeAuth: true,
  includeAdminOrPlans: true,
  labels: {
    home: i18n.t('nav.home'),
    browse: i18n.t('nav.browse'),
    libraries: i18n.t('nav.libraries'),
    liveTv: i18n.t('nav.liveTv'),
    watchlist: i18n.t('nav.watchlist'),
    search: i18n.t('nav.search'),
    settings: i18n.t('nav.settings'),
    plans: i18n.t('nav.plans'),
    admin: i18n.t('nav.admin'),
  },
});

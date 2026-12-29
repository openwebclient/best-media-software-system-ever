import type { BackendCapabilities } from '@openwebclient/backend-contract';
import type { I18nInstance } from '@openwebclient/core/i18n';
import type { SideNavItem } from '@openwebclient/ui-kit';

/**
 * Builds the capability-driven primary navigation rail based on the
 * injected `MediaBackendContract.capabilities` and active `i18n` locale.
 */
export const buildNavItems = (
  caps: Readonly<BackendCapabilities>,
  i18n: Pick<I18nInstance, 't'>,
): SideNavItem[] => {
  const entries: ReadonlyArray<readonly [boolean, string, string]> = [
    [true, '/', i18n.t('nav.home')],
    [true, '/browse', i18n.t('nav.browse')],
    [caps.multiLibrary, '/libraries', i18n.t('nav.libraries')],
    [caps.liveTvEpg, '/live-tv', i18n.t('nav.liveTv')],
    [true, '/comics', 'Comics & Manga'],
    [true, '/watchlist', i18n.t('nav.watchlist')],
    [true, '/open-media', 'Open Media'],
    [true, '/search', i18n.t('nav.search')],
    [true, '/settings', i18n.t('nav.settings')],
    [true, '/servers', 'Connect Server'],
    [true, '/auth', 'Sign In'],
    [!caps.serverAdmin, '/plans', i18n.t('nav.plans')],
    [caps.serverAdmin, '/admin', i18n.t('nav.admin')],
  ];

  return entries.filter(([enabled]) => enabled).map(([, path, label]) => ({ path, label }));
};

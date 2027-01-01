/** Function signature for optional i18n translators resolving copy keys. */
export type ShellCopyTranslator = (key: ShellLabelKey) => string | undefined;

/** Canonical i18n keys for shell account menu, navigation links, and DevTools labels. */
export const SHELL_LABEL_KEY = Object.freeze({
  GUEST_DISPLAY_NAME: 'shell.account.guestDisplayName',
  CONNECTED_SUBTITLE: 'shell.account.connectedSubtitle',
  OFFLINE_SUBTITLE: 'shell.account.offlineSubtitle',
  PROFILE_FALLBACK_NAME: 'shell.account.profileFallbackName',
  MANAGE_CONNECTION: 'shell.account.manageConnection',
  CONNECT_JELLYFIN: 'shell.account.connectJellyfin',
  LINK_PROFILES: 'shell.nav.profiles',
  LINK_SERVERS: 'shell.nav.servers',
  LINK_SETTINGS: 'shell.nav.settings',
  LINK_PLANS: 'shell.nav.plans',
  BACKEND_JELLYFIN: 'shell.devtools.backendJellyfin',
  BACKEND_OTT: 'shell.devtools.backendOtt',
  HOME_TITLE: 'shell.seo.homeTitle',
});

/** Union of all valid shell UI copy keys. */
export type ShellLabelKey = (typeof SHELL_LABEL_KEY)[keyof typeof SHELL_LABEL_KEY];

const SHELL_LABEL_KEY_SET = new Set<string>(Object.values(SHELL_LABEL_KEY));

/** Runtime type guard validating whether an unknown value is a `ShellLabelKey`. */
export const isShellLabelKey = (value: unknown): value is ShellLabelKey =>
  typeof value === 'string' && SHELL_LABEL_KEY_SET.has(value);

/** Default English copy catalog for shell account menu and DevTools surfaces. */
export const DEFAULT_SHELL_LABELS: Readonly<Record<ShellLabelKey, string>> = Object.freeze({
  [SHELL_LABEL_KEY.GUEST_DISPLAY_NAME]: 'Guest',
  [SHELL_LABEL_KEY.CONNECTED_SUBTITLE]: 'Jellyfin Connected',
  [SHELL_LABEL_KEY.OFFLINE_SUBTITLE]: 'Offline · Demo Library',
  [SHELL_LABEL_KEY.PROFILE_FALLBACK_NAME]: 'Profile',
  [SHELL_LABEL_KEY.MANAGE_CONNECTION]: 'Manage Server Connection',
  [SHELL_LABEL_KEY.CONNECT_JELLYFIN]: 'Connect Jellyfin Server',
  [SHELL_LABEL_KEY.LINK_PROFILES]: 'Profiles',
  [SHELL_LABEL_KEY.LINK_SERVERS]: 'Servers',
  [SHELL_LABEL_KEY.LINK_SETTINGS]: 'Settings',
  [SHELL_LABEL_KEY.LINK_PLANS]: 'Plans',
  [SHELL_LABEL_KEY.BACKEND_JELLYFIN]: 'Jellyfin Server',
  [SHELL_LABEL_KEY.BACKEND_OTT]: 'Streaming OTT',
  [SHELL_LABEL_KEY.HOME_TITLE]: 'Home',
});

/** Resolves a shell copy key via an optional translator, falling back to English defaults. */
export const resolveShellLabel = (key: ShellLabelKey, t?: ShellCopyTranslator): string =>
  t?.(key) ?? DEFAULT_SHELL_LABELS[key];

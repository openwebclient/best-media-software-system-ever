import type { SbcAccountMenu } from '@openwebclient/ui-account';
import { selectActiveProfile } from '#selectors';
import { jellyfinConnectionStore } from '../../shared/state/jellyfinConnectionStore.ts';
import type { ComposerState } from '#types';
import { SHELL_LABEL_KEY, resolveShellLabel, type ShellCopyTranslator } from './shellCopy.ts';

/** Capability-projected contract type accepted by `<sbc-account-menu>`. */
export type ComposerAccountMenuContract = NonNullable<SbcAccountMenu['contract']>;

/** Projects active profile, Jellyfin connection state, and quick links into `AccountMenuContract`. */
export const buildAccountMenuContract = (
  state: ComposerState,
  t?: ShellCopyTranslator,
): ComposerAccountMenuContract => {
  const jf = jellyfinConnectionStore.getRedactedSummary();
  const activeProfile = selectActiveProfile(state);
  const profilesState = state.profiles;
  const isAuthenticated = jf.connected || state.session.authenticated;

  const displayName = jf.username
    || (typeof activeProfile?.['name'] === 'string' && activeProfile['name'])
    || (typeof state.session.user?.['name'] === 'string' && state.session.user['name'])
    || resolveShellLabel(SHELL_LABEL_KEY.GUEST_DISPLAY_NAME, t);

  const subtitle = jf.connected
    ? (jf.serverName || jf.serverUrl || resolveShellLabel(SHELL_LABEL_KEY.CONNECTED_SUBTITLE, t))
    : resolveShellLabel(SHELL_LABEL_KEY.OFFLINE_SUBTITLE, t);

  const profiles = profilesState.items
    .map((p) => ({
      id: String(p['id'] ?? ''),
      name: String(p['name'] ?? resolveShellLabel(SHELL_LABEL_KEY.PROFILE_FALLBACK_NAME, t)),
      active: p['id'] === profilesState.activeProfileId,
    }))
    .filter((p) => p.id.length > 0);

  return {
    sessionKind: isAuthenticated ? 'authenticated' : 'anonymous',
    identity: {
      displayName,
      subtitle,
      initials: displayName.slice(0, 2).toUpperCase(),
    },
    ...(profiles.length > 0 ? { profiles } : {}),
    primaryAction: jf.connected
      ? { kind: 'manage-connection', label: resolveShellLabel(SHELL_LABEL_KEY.MANAGE_CONNECTION, t) }
      : { kind: 'sign-in', label: resolveShellLabel(SHELL_LABEL_KEY.CONNECT_JELLYFIN, t) },
    links: [
      { label: resolveShellLabel(SHELL_LABEL_KEY.LINK_PROFILES, t), path: '/profiles' },
      { label: resolveShellLabel(SHELL_LABEL_KEY.LINK_SERVERS, t), path: '/settings?tab=servers' },
      { label: resolveShellLabel(SHELL_LABEL_KEY.LINK_SETTINGS, t), path: '/settings' },
      ...(jf.connected ? [] : [{ label: resolveShellLabel(SHELL_LABEL_KEY.LINK_PLANS, t), path: '/plans' }]),
    ],
    appVersion: '0.1.0',
  };
};

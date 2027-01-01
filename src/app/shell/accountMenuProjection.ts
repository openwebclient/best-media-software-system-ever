import type { SbcAccountMenu } from '@openwebclient/ui-account';
import { selectActiveProfile } from '#selectors';
import { jellyfinConnectionStore } from '../../shared/state/jellyfinConnectionStore.ts';
import type { ComposerState } from '#types';

/** Capability-projected contract type accepted by `<sbc-account-menu>`. */
export type ComposerAccountMenuContract = NonNullable<SbcAccountMenu['contract']>;

/** Projects active profile, Jellyfin connection state, and quick links into `AccountMenuContract`. */
export const buildAccountMenuContract = (state: ComposerState): ComposerAccountMenuContract => {
  const jf = jellyfinConnectionStore.getRedactedSummary();
  const activeProfile = selectActiveProfile(state);
  const profilesState = state.profiles;
  const isAuthenticated = jf.connected || state.session.authenticated;

  const displayName = jf.username
    || (typeof activeProfile?.['name'] === 'string' && activeProfile['name'])
    || (typeof state.session.user?.['name'] === 'string' && state.session.user['name'])
    || 'Guest';

  const subtitle = jf.connected
    ? (jf.serverName || jf.serverUrl || 'Jellyfin Connected')
    : 'Offline · Demo Library';

  const profiles = profilesState.items
    .map((p) => ({
      id: String(p['id'] ?? ''),
      name: String(p['name'] ?? 'Profile'),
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
      ? { kind: 'manage-connection', label: 'Manage Server Connection' }
      : { kind: 'sign-in', label: 'Connect Jellyfin Server' },
    links: [
      { label: 'Profiles', path: '/profiles' },
      { label: 'Servers', path: '/servers' },
      { label: 'Settings', path: '/settings' },
      ...(jf.connected ? [] : [{ label: 'Plans', path: '/plans' }]),
    ],
    appVersion: '0.1.0',
  };
};

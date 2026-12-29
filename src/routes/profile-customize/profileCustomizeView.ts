import { selectProfilesState } from '#selectors';
import { mountEl, toProfileRecords, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/profile-customize` avatar, name, and primary profile editor view. */
export const renderProfileCustomizeView = ({ state, viewHost }: ViewRendererContext): void => {
  const p = selectProfilesState(state), items = toProfileRecords(p.items), a = items.find((x) => x.id === p.activeProfileId) ?? items[0];
  mountEl(viewHost, 'sbc-profile-customization', {
    config: {
      mode: 'customize', ...(a?.id !== undefined ? { profileId: a.id } : {}),
      profileName: a?.name || 'Primary',
      profiles: items.map((x, i) => ({ id: x.id || `profile-${i}`, name: x.name || 'Profile', isPrimary: i === 0 })),
    },
  });
};

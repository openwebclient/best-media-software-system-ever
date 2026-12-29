import { selectProfilesState } from '#selectors';
import { mountEl, renderPanelHeader, toProfileRecords, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/profiles` household profile switcher and maturity manager view. */
export const renderProfilesView = ({ state, viewHost }: ViewRendererContext): void => {
  renderPanelHeader(viewHost, 'Household Profiles', 'Profiles &amp; maturity controls.');
  const p = selectProfilesState(state);
  mountEl(viewHost, 'sbc-profile-manager', { profiles: toProfileRecords(p.items), activeProfileId: p.activeProfileId });
};

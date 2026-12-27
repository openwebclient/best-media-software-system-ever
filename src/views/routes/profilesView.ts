import { selectProfilesState } from '#selectors';
import { mountEl, renderPanelHeader, toProfileRecords, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/profiles` household profile switcher and maturity manager view. */
export function renderProfilesView({ state, viewHost }: ViewRendererContext): void {
  renderPanelHeader(viewHost, 'Household Profiles', 'Profiles &amp; maturity controls.');
  const p = selectProfilesState(state);
  mountEl(viewHost, 'sbc-profile-manager', { profiles: toProfileRecords(p.items), activeProfileId: p.activeProfileId });
}

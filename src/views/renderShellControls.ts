import {
  DEVICE_TARGET_OPTIONS,
  listThemePresets,
} from 'shared-browser-client-components';

/** Inputs used to render the Media Composer header controls (`Theme`, `Target`, and `Source`). */
export interface RenderShellControlsOptions {
  readonly activeThemeId: string;
  readonly activeTargetId: string;
  readonly activeBackendFlavor: string;
  readonly showTargetSwitcher: boolean;
  readonly showBackendSwitcher: boolean;
}

/** Renders the declarative header switcher markup (`Theme`, `Target`, `Source`, and version badge). */
export function renderShellControlsHtml({
  activeThemeId,
  activeTargetId,
  activeBackendFlavor,
  showTargetSwitcher,
  showBackendSwitcher,
}: RenderShellControlsOptions): string {
  const themeOptions = listThemePresets()
    .map((p) => `<option value="${p.id}" ${p.id === activeThemeId ? 'selected' : ''}>${p.label}</option>`)
    .join('');

  const targetOptions = DEVICE_TARGET_OPTIONS
    .map((t) => `<option value="${t.id}" ${t.id === activeTargetId ? 'selected' : ''}>${t.label}</option>`)
    .join('');

  const targetHtml = showTargetSwitcher
    ? `<label>Device Target:<select id="bmsse-target-select">${targetOptions}</select></label>`
    : '';

  const backendHtml = showBackendSwitcher
    ? `<label>Source:<select id="bmsse-backend-select"><option value="jellyfin" ${activeBackendFlavor === 'jellyfin' ? 'selected' : ''}>Jellyfin Server</option><option value="ott" ${activeBackendFlavor === 'ott' ? 'selected' : ''}>Streaming OTT</option></select></label>`
    : '';

  return `
    <label>Theme:<select id="bmsse-theme-select">${themeOptions}</select></label>
    ${targetHtml}
    ${backendHtml}
    <sbc-app-version></sbc-app-version>
  `;
}

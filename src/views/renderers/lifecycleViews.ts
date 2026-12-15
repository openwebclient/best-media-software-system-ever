import type {
  ProfileRecord,
  SbcComplianceGate,
  SbcOnboardingSplash,
  SbcProfileCustomization,
} from 'shared-browser-client-components';
import { selectProfilesState } from '../../selectors/index.ts';
import type { ViewRendererContext } from './catalogViews.ts';

export function renderTosView({ viewHost }: ViewRendererContext): void {
  const gate = document.createElement('sbc-compliance-gate') as SbcComplianceGate;
  gate.config = { kind: 'tos', tosVersion: '2026-01' };
  viewHost.appendChild(gate);
}

export function renderForceUpdateView({ viewHost }: ViewRendererContext): void {
  const gate = document.createElement('sbc-compliance-gate') as SbcComplianceGate;
  gate.config = { kind: 'force-update', version: '0.1.0', minVersion: '0.2.0' };
  viewHost.appendChild(gate);
}

export function renderSessionExpiredView({ viewHost }: ViewRendererContext): void {
  const gate = document.createElement('sbc-compliance-gate') as SbcComplianceGate;
  gate.config = { kind: 'session-expired' };
  viewHost.appendChild(gate);
}

export function renderOnboardingView({ viewHost }: ViewRendererContext): void {
  const ob = document.createElement('sbc-onboarding-splash') as SbcOnboardingSplash;
  ob.setAttribute('mode', 'onboarding');
  viewHost.appendChild(ob);
}

export function renderProfileCustomizeView({ state, viewHost }: ViewRendererContext): void {
  const profiles = selectProfilesState(state);
  const items = profiles.items as ProfileRecord[];
  const active =
    items.find((p) => p.id === profiles.activeProfileId) ?? items[0];

  const panel = document.createElement('sbc-profile-customization') as SbcProfileCustomization;
  panel.config = {
    mode: 'customize',
    profileId: active?.id,
    profileName: active?.name || 'Primary Profile',
    profiles: items.map((p, idx) => ({
      id: p.id || `profile-${idx}`,
      name: p.name || 'Profile',
      isPrimary: idx === 0,
    })),
  };
  viewHost.appendChild(panel);
}

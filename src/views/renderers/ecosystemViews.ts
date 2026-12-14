import type {
  ProfileRecord,
  SbcAdminDashboard,
  SbcAuthGate,
  SbcCastPicker,
  SbcDownloadsPanel,
  SbcLiveTvGuide,
  SbcProfileManager,
  SbcSettingsRouter,
  SbcSubtitlePreviewer,
  SbcSyncPlayPanel,
} from 'shared-browser-client-components';
import {
  selectLiveTvState,
  selectProfilesState,
} from '../../selectors/index.ts';
import type { ViewRendererContext } from './catalogViews.ts';

export function renderLiveTvView({ app, state, viewHost }: ViewRendererContext): void {
  const liveTv = selectLiveTvState(state);
  const guide = document.createElement('sbc-live-tv-guide') as SbcLiveTvGuide;
  guide.channels = liveTv.channels;
  guide.programs = liveTv.programs;
  guide.timers = liveTv.timers;
  guide.supportsDvr = app.backend.capabilities.dvrTimers;
  viewHost.appendChild(guide);
}

export function renderSyncPlayView({ app, viewHost }: ViewRendererContext): void {
  const sp = document.createElement('sbc-syncplay-panel') as SbcSyncPlayPanel;
  sp.syncState = app.syncPlay.getState();
  viewHost.appendChild(sp);
}

export function renderDownloadsView({ app, viewHost }: ViewRendererContext): void {
  const dl = document.createElement('sbc-downloads-panel') as SbcDownloadsPanel;
  dl.downloads = app.downloads.list();
  viewHost.appendChild(dl);
}

export function renderCastView({ app, viewHost }: ViewRendererContext): void {
  const cp = document.createElement('sbc-cast-picker') as SbcCastPicker;
  cp.castState = app.cast.getState() as unknown as Parameters<typeof cp.castState extends never ? never : (s: SbcCastPicker['castState']) => void>[0];
  viewHost.appendChild(cp);
}

export function renderProfilesView({ state, viewHost }: ViewRendererContext): void {
  const profiles = selectProfilesState(state);
  const mgr = document.createElement('sbc-profile-manager') as SbcProfileManager;
  mgr.profiles = profiles.items as ProfileRecord[];
  mgr.activeProfileId = profiles.activeProfileId;
  viewHost.appendChild(mgr);
}

export function renderPlansView({ viewHost }: ViewRendererContext): void {
  viewHost.appendChild(document.createElement('sbc-paywall-plans'));
}

export function renderSettingsView({ app, state, viewHost }: ViewRendererContext): void {
  const settings = document.createElement('sbc-settings-router') as SbcSettingsRouter;
  settings.settings = state.settings;
  settings.deviceInfo = {
    targetId: app.deviceContext.targetId,
    clientClass: app.deviceContext.clientClass,
    backendId: app.backend.id,
    capabilities: app.backend.capabilities,
    basePath: app.router.basePath,
  };
  viewHost.appendChild(settings);

  const ccPrev = document.createElement('sbc-subtitle-previewer') as SbcSubtitlePreviewer;
  ccPrev.subtitleStyle = app.playback.getState().subtitleStyle;
  viewHost.appendChild(ccPrev);
}

export function renderAdminView({ state, viewHost }: ViewRendererContext): void {
  const dash = document.createElement('sbc-admin-dashboard') as SbcAdminDashboard;
  dash.serverInfo = state.adminInfo;
  viewHost.appendChild(dash);
}

export function renderAuthView({ app, viewHost }: ViewRendererContext): void {
  const auth = document.createElement('sbc-auth-gate') as SbcAuthGate;
  auth.setAttribute(
    'mode',
    app.backend.capabilities.quickConnect
      ? 'quick-connect'
      : app.targetConfig.authMode || 'email',
  );
  viewHost.appendChild(auth);
}

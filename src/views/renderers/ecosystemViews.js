import {
  selectLiveTvState,
  selectProfilesState,
} from '../../selectors/index.js';

export function renderLiveTvView({ app, state, viewHost }) {
  const liveTv = selectLiveTvState(state);
  const guide = document.createElement('sbc-live-tv-guide');
  guide.channels = liveTv.channels;
  guide.programs = liveTv.programs;
  guide.timers = liveTv.timers;
  guide.supportsDvr = app.backend.capabilities.dvrTimers;
  viewHost.appendChild(guide);
}

export function renderSyncPlayView({ app, viewHost }) {
  const sp = document.createElement('sbc-syncplay-panel');
  sp.syncState = app.syncPlay.getState();
  viewHost.appendChild(sp);
}

export function renderDownloadsView({ app, viewHost }) {
  const dl = document.createElement('sbc-downloads-panel');
  dl.downloads = app.downloads.list();
  viewHost.appendChild(dl);
}

export function renderCastView({ app, viewHost }) {
  const cp = document.createElement('sbc-cast-picker');
  cp.castState = app.cast.getState();
  viewHost.appendChild(cp);
}

export function renderProfilesView({ state, viewHost }) {
  const profiles = selectProfilesState(state);
  const mgr = document.createElement('sbc-profile-manager');
  mgr.profiles = profiles.items;
  mgr.activeProfileId = profiles.activeProfileId;
  viewHost.appendChild(mgr);
}

export function renderPlansView({ viewHost }) {
  viewHost.appendChild(document.createElement('sbc-paywall-plans'));
}

export function renderSettingsView({ app, state, viewHost }) {
  const settings = document.createElement('sbc-settings-router');
  settings.settings = state.settings;
  settings.deviceInfo = {
    targetId: app.deviceContext.targetId,
    clientClass: app.deviceContext.clientClass,
    backendId: app.backend.id,
    capabilities: app.backend.capabilities,
    basePath: app.router.basePath,
  };
  viewHost.appendChild(settings);

  const ccPrev = document.createElement('sbc-subtitle-previewer');
  ccPrev.subtitleStyle = app.playback.getState().subtitleStyle;
  viewHost.appendChild(ccPrev);
}

export function renderAdminView({ state, viewHost }) {
  const dash = document.createElement('sbc-admin-dashboard');
  dash.serverInfo = state.adminInfo;
  viewHost.appendChild(dash);
}

export function renderAuthView({ app, viewHost }) {
  const auth = document.createElement('sbc-auth-gate');
  auth.setAttribute(
    'mode',
    app.backend.capabilities.quickConnect
      ? 'quick-connect'
      : app.targetConfig.authMode || 'email',
  );
  viewHost.appendChild(auth);
}

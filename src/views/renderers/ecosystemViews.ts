import type {
  EndSlateItem,
  ProfileRecord,
  SbcAdminDashboard,
  SbcAuthGate,
  SbcCastPicker,
  SbcDownloadsPanel,
  SbcEndSlate,
  SbcLiveCountdown,
  SbcLiveTvGuide,
  SbcPaywallPlans,
  SbcProfileManager,
  SbcSettingsRouter,
  SbcSourceLauncher,
  SbcSubtitlePreviewer,
  SbcSyncPlayPanel,
} from 'shared-browser-client-components';
import {
  selectCatalogState,
  selectLiveTvState,
  selectProfilesState,
} from '../../selectors/index.ts';
import type { ViewRendererContext } from './catalogViews.ts';

export function renderSourceView({ app, viewHost }: ViewRendererContext): void {
  const launcher = document.createElement('sbc-source-launcher') as SbcSourceLauncher;
  launcher.deviceContext = app.deviceContext;
  launcher.eventBus = app.eventBus;
  viewHost.appendChild(launcher);
}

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
  const st = app.cast.getState();

  cp.castState = {
    supported: st.supported,
    selectedSessionId: st.selectedSessionId,
    sessions: st.sessions.map((s) => ({
      id: String(s.id ?? ''),
      deviceName: typeof s.deviceName === 'string' ? s.deviceName : undefined,
      nowPlaying: typeof s.nowPlaying === 'string' ? s.nowPlaying : null,
    })),
  };

  viewHost.appendChild(cp);
}

export function renderProfilesView({ state, viewHost }: ViewRendererContext): void {
  const profiles = selectProfilesState(state);
  const mgr = document.createElement('sbc-profile-manager') as SbcProfileManager;
  mgr.profiles = profiles.items as ProfileRecord[];
  mgr.activeProfileId = profiles.activeProfileId;
  viewHost.appendChild(mgr);
}

export function renderPlansView({ app, viewHost }: ViewRendererContext): void {
  const paywall = document.createElement('sbc-paywall-plans') as SbcPaywallPlans;
  paywall.billingProvider = app.billing.provider;
  viewHost.appendChild(paywall);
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

export function renderEndSlateView({ app, state, viewHost }: ViewRendererContext): void {
  const pb = app.playback.getState();
  const catalog = selectCatalogState(state);
  const slate = document.createElement('sbc-end-slate') as SbcEndSlate;
  const recs = (catalog.rails?.[0]?.['items'] as EndSlateItem[] | undefined) ?? [];
  slate.endSlateData = {
    completedItem: (pb.item as EndSlateItem | null) ?? null,
    upNextItem: (pb.upNextItem as EndSlateItem | null) ?? null,
    countdownSec: pb.upNextCountdownSec,
    recommendations: recs.filter((r) => r.id !== pb.item?.id),
  };
  viewHost.appendChild(slate);
}

export function renderLiveCountdownView({ route, state, viewHost }: ViewRendererContext): void {
  const liveTv = selectLiveTvState(state);
  const prog = liveTv.programs.find((p) => p.id === route.params['id']) ?? liveTv.programs[0];
  const countdown = document.createElement('sbc-live-countdown') as SbcLiveCountdown;

  countdown.eventInfo = prog
    ? {
        id: prog.id,
        title: prog.title,
        startsAtIso: String(prog['startIso'] ?? new Date().toISOString()),
        endsAtIso: prog['endIso'] ? String(prog['endIso']) : undefined,
      }
    : { id: 'live-default', title: 'Live Broadcast', startsAtIso: new Date().toISOString() };
  viewHost.appendChild(countdown);
}

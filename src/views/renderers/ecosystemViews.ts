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
import { selectCatalogState, selectLiveTvState, selectProfilesState } from '../../selectors/index.ts';
import { mountEl } from './artworkResolver.ts';
import type { ViewRendererContext } from './catalogViews.ts';

/** Renders the lightweight server admin dashboard custom element. */
export function renderAdminView({ state, viewHost }: ViewRendererContext): void {
  mountEl<SbcAdminDashboard>(viewHost, 'sbc-admin-dashboard', (el) => { el.serverInfo = state.adminInfo; });
}

/** View renderers for Live TV, SyncPlay, downloads, casting, profiles, billing, and auth routes. */
export const ECOSYSTEM_VIEW_RENDERERS: Readonly<Record<string, (ctx: ViewRendererContext) => void>> = {
  source: ({ app, viewHost }) => {
    mountEl<SbcSourceLauncher>(viewHost, 'sbc-source-launcher', (el) => {
      el.deviceContext = app.deviceContext;
      el.eventBus = app.eventBus;
    });
  },
  'live-tv': ({ app, state, viewHost }) => {
    const liveTv = selectLiveTvState(state);
    mountEl<SbcLiveTvGuide>(viewHost, 'sbc-live-tv-guide', (el) => {
      el.channels = liveTv.channels;
      el.programs = liveTv.programs;
      el.timers = liveTv.timers;
      el.supportsDvr = app.backend.capabilities.dvrTimers;
    });
  },
  syncplay: ({ app, viewHost }) => {
    mountEl<SbcSyncPlayPanel>(viewHost, 'sbc-syncplay-panel', (el) => { el.syncState = app.syncPlay.getState(); });
  },
  downloads: ({ app, viewHost }) => {
    mountEl<SbcDownloadsPanel>(viewHost, 'sbc-downloads-panel', (el) => { el.downloads = app.downloads.list(); });
  },
  cast: ({ app, viewHost }) => {
    const st = app.cast.getState();
    mountEl<SbcCastPicker>(viewHost, 'sbc-cast-picker', (el) => {
      el.castState = {
        supported: st.supported,
        selectedSessionId: st.selectedSessionId,
        sessions: st.sessions.map((s) => ({
          id: String(s.id ?? ''),
          deviceName: typeof s.deviceName === 'string' ? s.deviceName : undefined,
          nowPlaying: typeof s.nowPlaying === 'string' ? s.nowPlaying : null,
        })),
      };
    });
  },
  profiles: ({ state, viewHost }) => {
    const profiles = selectProfilesState(state);
    mountEl<SbcProfileManager>(viewHost, 'sbc-profile-manager', (el) => {
      el.profiles = profiles.items as ProfileRecord[];
      el.activeProfileId = profiles.activeProfileId;
    });
  },
  plans: ({ app, viewHost }) => {
    mountEl<SbcPaywallPlans>(viewHost, 'sbc-paywall-plans', (el) => { el.billingProvider = app.billing.provider; });
  },
  settings: ({ app, state, viewHost }) => {
    mountEl<SbcSettingsRouter>(viewHost, 'sbc-settings-router', (el) => {
      el.settings = state.settings;
      el.deviceInfo = {
        targetId: app.deviceContext.targetId,
        clientClass: app.deviceContext.clientClass,
        backendId: app.backend.id,
        capabilities: app.backend.capabilities,
        basePath: app.router.basePath,
      };
    });
    mountEl<SbcSubtitlePreviewer>(viewHost, 'sbc-subtitle-previewer', (el) => {
      el.subtitleStyle = app.playback.getState().subtitleStyle;
    });
  },
  auth: ({ app, viewHost }) => {
    mountEl<SbcAuthGate>(viewHost, 'sbc-auth-gate', (el) => {
      el.setAttribute('mode', app.backend.capabilities.quickConnect ? 'quick-connect' : app.targetConfig.authMode || 'email');
    });
  },
  'end-slate': ({ app, state, viewHost }) => {
    const pb = app.playback.getState();
    const recs = (selectCatalogState(state).rails?.[0]?.['items'] as EndSlateItem[] | undefined) ?? [];
    mountEl<SbcEndSlate>(viewHost, 'sbc-end-slate', (el) => {
      el.endSlateData = {
        completedItem: (pb.item as EndSlateItem | null) ?? null,
        upNextItem: (pb.upNextItem as EndSlateItem | null) ?? null,
        countdownSec: pb.upNextCountdownSec,
        recommendations: recs.filter((r) => r.id !== pb.item?.id),
      };
    });
  },
  'live-countdown': ({ route, state, viewHost }) => {
    const programs = selectLiveTvState(state).programs;
    const prog = programs.find((p) => p.id === route.params['id']) ?? programs[0];
    mountEl<SbcLiveCountdown>(viewHost, 'sbc-live-countdown', (el) => {
      el.eventInfo = prog
        ? {
            id: prog.id,
            title: prog.title,
            startsAtIso: String(prog['startIso'] ?? new Date().toISOString()),
            endsAtIso: prog['endIso'] ? String(prog['endIso']) : undefined,
          }
        : { id: 'live-default', title: 'Live Broadcast', startsAtIso: new Date().toISOString() };
    });
  },
};

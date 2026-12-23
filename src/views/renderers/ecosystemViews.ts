import {
  DEFAULT_EPG, DEFAULT_LIVE_CHANNELS,
  type EndSlateItem, type ProfileRecord, type SbcAccountMigration, type SbcAdminDashboard, type SbcAuthGate, type SbcCastPicker,
  type SbcCatalogFilterBar, type SbcCommunityPanel, type SbcComplianceGate, type SbcCustomLists, type SbcDownloadsPanel, type SbcEndSlate,
  type SbcLiveCountdown, type SbcLiveTvGuide, type SbcOnboardingSplash, type SbcPaywallPlans, type SbcProfileCustomization,
  type SbcProfileManager, type SbcReleaseCalendar, type SbcSettingsRouter, type SbcSourceLauncher, type SbcSubtitlePreviewer,
  type SbcSyncPlayPanel, type SbcTrailerPreview,
} from 'shared-browser-client-components';
import { selectCatalogState, selectLiveTvState, selectProfilesState, selectSelectedItem } from '../../selectors/index.ts';
import { mountEl, renderPanelHeader, type ViewRendererContext } from './rendererPrimitives.ts';

const mountGate = (h: HTMLElement, c: SbcComplianceGate['config']): void => { mountEl<SbcComplianceGate>(h, 'sbc-compliance-gate', (e) => { e.config = c; }); };
const mountAcc = (h: HTMLElement, m: 'migrate' | 'soft-register'): void => { mountEl<SbcAccountMigration>(h, 'sbc-account-migration', (e) => { e.mode = m; }); };

/** Renders the lightweight server admin dashboard custom element. */
export function renderAdminView({ state, viewHost }: ViewRendererContext): void {
  mountEl<SbcAdminDashboard>(viewHost, 'sbc-admin-dashboard', (el) => { el.serverInfo = state.adminInfo; });
}

/** View renderers for Live TV, SyncPlay, downloads, casting, profiles, billing, community, compliance, and auth routes. */
export const ECOSYSTEM_VIEW_RENDERERS: Readonly<Record<string, (ctx: ViewRendererContext) => void>> = {
  source: ({ app, viewHost }) => {
    renderPanelHeader(viewHost, 'Open Media (Universal Local &amp; Network Player)', 'Play local video/audio &amp; subtitle files directly from your machine, or open HLS/DASH/MP4 streams natively — zero iframes.');
    mountEl<SbcSourceLauncher>(viewHost, 'sbc-source-launcher', (el) => { el.deviceContext = app.deviceContext; el.eventBus = app.eventBus; });
  },
  'live-tv': ({ app, state, viewHost }) => {
    renderPanelHeader(viewHost, 'Live TV &amp; Public IPTV Broadcasts', 'Tune verified 24/7 live HLS IPTV channels or import any public .m3u playlist.');
    const l = selectLiveTvState(state);
    const channels = l.channels.length > 0
      ? l.channels
      : DEFAULT_LIVE_CHANNELS.map((c) => ({ id: String(c.id ?? ''), title: String(c.title ?? 'Live IPTV'), streamUrl: String(c['streamUrl'] ?? ''), group: Array.isArray(c.genres) ? c.genres.join(' · ') : 'Live IPTV' }));
    const programs = l.programs.length > 0 ? l.programs : [...DEFAULT_EPG];
    mountEl<SbcLiveTvGuide>(viewHost, 'sbc-live-tv-guide', (el) => { el.channels = channels; el.programs = programs; el.timers = l.timers; el.supportsDvr = app.backend.capabilities.dvrTimers; });
  },
  syncplay: ({ app, viewHost }) => { mountEl<SbcSyncPlayPanel>(viewHost, 'sbc-syncplay-panel', (el) => { el.syncState = app.syncPlay.getState(); }); },
  downloads: ({ app, viewHost }) => { mountEl<SbcDownloadsPanel>(viewHost, 'sbc-downloads-panel', (el) => { el.downloads = app.downloads.list(); }); },
  cast: ({ app, viewHost }) => {
    const st = app.cast.getState();
    mountEl<SbcCastPicker>(viewHost, 'sbc-cast-picker', (el) => {
      el.castState = {
        supported: st.supported, selectedSessionId: st.selectedSessionId,
        sessions: st.sessions.map((s) => ({ id: String(s.id ?? ''), deviceName: typeof s.deviceName === 'string' ? s.deviceName : undefined, nowPlaying: typeof s.nowPlaying === 'string' ? s.nowPlaying : null })),
      };
    });
  },
  profiles: ({ state, viewHost }) => {
    renderPanelHeader(viewHost, 'Household Profiles', 'Switch active household viewer profiles or maturity controls without reloading the page.');
    const p = selectProfilesState(state);
    mountEl<SbcProfileManager>(viewHost, 'sbc-profile-manager', (el) => { el.profiles = p.items as ProfileRecord[]; el.activeProfileId = p.activeProfileId; });
  },
  plans: ({ app, viewHost }) => { mountEl<SbcPaywallPlans>(viewHost, 'sbc-paywall-plans', (el) => { el.billingProvider = app.billing.provider; }); },
  settings: ({ app, state, viewHost }) => {
    renderPanelHeader(viewHost, 'Playback &amp; Device Settings', 'Adjust language, captions, autoplay, and inspect the active DeviceContext profile. Use Lab ▾ or Shift+D anytime for DevTools.');
    mountEl<SbcSettingsRouter>(viewHost, 'sbc-settings-router', (el) => {
      el.settings = state.settings;
      el.deviceInfo = { targetId: app.deviceContext.targetId, clientClass: app.deviceContext.clientClass, backendId: app.backend.id, capabilities: app.backend.capabilities, basePath: app.router.basePath };
    });
    mountEl<SbcSubtitlePreviewer>(viewHost, 'sbc-subtitle-previewer', (el) => { el.subtitleStyle = app.playback.getState().subtitleStyle; });
  },
  auth: ({ app, viewHost }) => {
    mountEl<SbcAuthGate>(viewHost, 'sbc-auth-gate', (el) => { el.setAttribute('mode', app.backend.capabilities.quickConnect ? 'quick-connect' : app.targetConfig.authMode || 'email'); });
  },
  'end-slate': ({ app, state, viewHost }) => {
    const pb = app.playback.getState();
    const recs = (selectCatalogState(state).rails?.[0]?.['items'] as EndSlateItem[] | undefined) ?? [];
    mountEl<SbcEndSlate>(viewHost, 'sbc-end-slate', (el) => {
      el.endSlateData = { completedItem: (pb.item as EndSlateItem | null) ?? null, upNextItem: (pb.upNextItem as EndSlateItem | null) ?? null, countdownSec: pb.upNextCountdownSec, recommendations: recs.filter((r) => r.id !== pb.item?.id) };
    });
  },
  'live-countdown': ({ route, state, viewHost }) => {
    const ps = selectLiveTvState(state).programs, p = ps.find((x) => x.id === route.params['id']) ?? ps[0];
    mountEl<SbcLiveCountdown>(viewHost, 'sbc-live-countdown', (el) => {
      el.eventInfo = p
        ? { id: p.id, title: p.title, startsAtIso: String(p['startIso'] ?? new Date().toISOString()), endsAtIso: p['endIso'] ? String(p['endIso']) : undefined }
        : { id: 'live-default', title: 'Live Broadcast', startsAtIso: new Date().toISOString() };
    });
  },
  calendar: ({ viewHost }) => {
    mountEl<SbcCatalogFilterBar>(viewHost, 'sbc-catalog-filter-bar');
    mountEl<SbcReleaseCalendar>(viewHost, 'sbc-release-calendar', (c) => {
      c.entries = [
        { id: 'sim-1', day: 'Mon', timeLabel: '14:00', title: 'Star Drifters', episodeLabel: 'EP 12', isDub: false },
        { id: 'sim-2', day: 'Mon', timeLabel: '16:30', title: 'Orbital Express', episodeLabel: 'EP 8', isDub: true },
      ];
    });
  },
  lists: ({ viewHost }) => { mountEl<SbcCustomLists>(viewHost, 'sbc-custom-lists', (e) => { e.lists = [{ id: 'list-weekend', name: 'Weekend Queue', itemIds: ['item-1', 'item-2'] }]; }); },
  community: ({ route, state, viewHost }) => {
    const s = selectSelectedItem(state) || selectCatalogState(state).hero;
    const id = String(route.params['id'] || s?.['id'] || 'item-1');
    mountEl<SbcTrailerPreview>(viewHost, 'sbc-trailer-preview', (e) => {
      e.item = { itemId: id, title: String(s?.['title'] || 'Featured Preview'), posterUrl: String(s?.['backdropUrl'] || s?.['posterUrl'] || ''), trailerUrl: String(s?.['trailerUrl'] || 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4') };
    });
    mountEl<SbcCommunityPanel>(viewHost, 'sbc-community-panel', (e) => {
      e.itemId = id;
      e.comments = [{ id: 'c-1', author: 'Viewer01', body: 'Incredible soundtrack and pacing.', rating: 5 }, { id: 'c-2', author: 'Viewer02', body: 'The final reveal changes everything.', spoiler: true, rating: 5 }];
    });
  },
  migration: ({ viewHost }) => mountAcc(viewHost, 'migrate'),
  'soft-register': ({ viewHost }) => mountAcc(viewHost, 'soft-register'),
  tos: ({ viewHost }) => mountGate(viewHost, { kind: 'tos', tosVersion: '2026-01' }),
  'force-update': ({ viewHost }) => mountGate(viewHost, { kind: 'force-update', version: '0.1.0', minVersion: '0.2.0' }),
  'session-expired': ({ viewHost }) => mountGate(viewHost, { kind: 'session-expired' }),
  onboarding: ({ viewHost }) => { mountEl<SbcOnboardingSplash>(viewHost, 'sbc-onboarding-splash', (e) => { e.setAttribute('mode', 'onboarding'); }); },
  'profile-customize': ({ state, viewHost }) => {
    const p = selectProfilesState(state), items = p.items as ProfileRecord[], a = items.find((x) => x.id === p.activeProfileId) ?? items[0];
    mountEl<SbcProfileCustomization>(viewHost, 'sbc-profile-customization', (el) => {
      el.config = { mode: 'customize', profileId: a?.id, profileName: a?.name || 'Primary Profile', profiles: items.map((x, i) => ({ id: x.id || `profile-${i}`, name: x.name || 'Profile', isPrimary: i === 0 })) };
    });
  },
};

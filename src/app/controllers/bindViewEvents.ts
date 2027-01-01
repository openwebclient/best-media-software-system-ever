import { createUniversalTrackCoordinator, type TrackCoordinatorEngineLike } from '@openwebclient/app-kit/player';
import { APP_VIEW_ID } from '@openwebclient/app-kit/routing';
import type { MediaEpisode } from '@openwebclient/data-types';
import type { SubtitleStyleOptions } from '@openwebclient/media-core';
import { selectLibrariesFromStore, selectPlaybackState } from '#selectors';
import {
  NAV_ACTION,
  PLAYBACK_STATUS,
  type ComposerApp,
  type PlaybackInfoWithSubtitles,
  type PlaybackSubtitleTrackDescriptor,
} from '#types';
import { hasPlayableSource, isRecord } from '#utils';
import { bindEcosystemEvents } from './bindEcosystemEvents.ts';
import { createBinderActions, createEventBinder, postSw } from './eventBinder.ts';

/** Binds all sbc-* CustomEvents on rootContainer to composer domain actions and returns a symmetric unbind callback. */
export const bindViewEvents = (app: ComposerApp, rootContainer: EventTarget, renderView: () => void): (() => void) => {
  const { on, unbind } = createEventBinder(rootContainer, renderView);
  const { tr, nav, notify } = createBinderActions(app);
  on<{ path?: string }>('sbc-navigate', (d) => nav(d.path || '/'));
  on<{ path?: string }>('sbc-details-breadcrumb', (d) => { if (d?.path) nav(d.path); });

  on<{ action?: string; item?: { id: string; title?: string } }>('sbc-hero-action', ({ action, item }) => {
    if (!item) return;
    void (action === 'play' ? app.playItem(item.id) : action === 'details' ? app.openItemDetails(item.id) : action === 'watchlist' ? app.toggleWatchlist(item) : 0);
  });
  on<{ id?: string; item?: { id?: string; rating?: string } }>('sbc-select-item', (d) => {
    if (!d?.id) return;
    const isLib = d.item?.rating === 'LIB' || selectLibrariesFromStore(app.store).some((l) => l.id === d.id);
    void (isLib ? app.openLibraryDetails(d.id) : app.openItemDetails(d.id));
  });

  const queueOffline = async (item: { id: string; title?: string }): Promise<void> => {
    const entry = await app.downloads.queueDownload({ id: item.id, title: item.title || item.id });
    postSw('CACHE_OFFLINE_MEDIA', entry.downloadUrl); tr('downloads:queue', { itemId: item.id }); notify('Saved.');
  };
  on<{ action?: string; item?: { id: string; title: string; episodes?: MediaEpisode[]; collectionItems?: Array<{ id: string }> } }>('sbc-details-action', async ({ action, item }) => {
    if (!item) return;
    if (action === 'play') await (item.episodes?.[0] ? app.playEpisode(item, item.episodes[0]) : app.playItem(item.collectionItems?.[0]?.id || item.id));
    else if (action === 'watchlist') await app.toggleWatchlist(item);
    else if (action === 'download') { await queueOffline(item); renderView(); }
  });

  on<{ item?: { id?: string; episodes?: MediaEpisode[] }; episode?: MediaEpisode }>('sbc-select-episode', (d) => { if (d?.episode?.id) void app.playEpisode(d.item, d.episode); });
  const switchTrack = async (kind: 'subtitle' | 'audio', id: string) => {
    const pb = app.playback, cur = selectPlaybackState(pb), info = app.getLastPlaybackInfo?.(), q: unknown = Reflect.get(rootContainer, 'querySelector');
    const el: unknown = typeof q === 'function' ? Reflect.apply(q, rootContainer, ['sbc-video-player']) : null;
    const lm: unknown = isRecord(el) ? el['loadMedia'] : null, hasEl = typeof lm === 'function';
    const load = (i: PlaybackInfoWithSubtitles, x: Record<string, unknown>) =>
      hasEl ? Reflect.apply(lm, el, [{ streamUrl: i.streamUrl, format: i.format || 'dash', drm: i.drm || null, deviceContext: app.deviceContext, eventBus: app.eventBus, autoplay: true, subtitlesUrl: i.subtitlesUrl ?? null, subtitleRequiresServerBurnIn: Boolean(i.subtitleRequiresServerBurnIn), ...x }]) : null;
    const subs = [...(info?.subtitleTrackDescriptors ?? []), ...(info?.subtitleTracks ?? [])].filter((t): t is PlaybackSubtitleTrackDescriptor => isRecord(t));
    const lbl = (t: PlaybackSubtitleTrackDescriptor) => t.label ?? t.id ?? t.language ?? '';

    const coord = createUniversalTrackCoordinator({
      getPlayer: (): TrackCoordinatorEngineLike => ({ ...pb, getState: () => ({ ...cur, playMethod: info?.playMethod ?? 'DirectPlay' }), load: () => {} }),
      initialAudioDescriptors: (info?.audioTracks ?? []).map((l, i) => ({ id: String(i), language: '', label: l, switchMode: info?.mediaSourceId || hasEl ? 'server-renegotiate' : 'in-band' })),
      initialSubtitleDescriptors: subs.map((t) => ({ id: t.requiresServerBurnIn && typeof t.index === 'number' ? String(t.index) : '', language: '', label: lbl(t), ...(t.requiresServerBurnIn ? { switchMode: 'server-renegotiate' as const } : { ...(t.deliveryUrl ? { url: t.deliveryUrl } : {}), ...(t.codec ? { codec: t.codec } : {}) }), ...(info?.subtitleRequiresServerBurnIn ? { burnedIn: true } : {}) })),
      loadSidecarSubtitle: async (d) => {
        if (d?.url && info?.streamUrl) await load(info, /\.(ass|ssa)(\?|$)/i.test(d.url) || /^(ass|ssa)$/i.test(d.codec ?? '') ? { assSubtitleUrl: d.url } : { subtitlesUrl: d.url, subtitleFallbackUrls: subs.find((t) => t.deliveryUrl === d.url)?.fallbackUrls ?? [] });
      },
      renegotiateTrack: async (o) => {
        if (!cur.item?.id) return;
        const next: PlaybackInfoWithSubtitles = await app.backend.playback.resolvePlaybackInfo(cur.item.id, { lowMemoryMode: app.deviceContext.playbackProfile.lowMemoryMode, startTimeSec: cur.positionSec, ...(o.audioTrackId ? { audioStreamIndex: Number(o.audioTrackId) } : {}), ...(o.subtitleTrackId === null ? { subtitleStreamIndex: -1 } : o.subtitleTrackId ? { subtitleStreamIndex: Number(o.subtitleTrackId) } : {}) });
        if (next?.streamUrl) { pb.load(cur.item, { playbackInfo: next }); await load(next, {}); }
      },
    });
    if (kind === 'audio') await coord.switchAudioTrack(/^\d+$/.test(id) ? (info?.audioTracks[Number(id)] ?? id) : id);
    else { const m = subs.find((t) => t.id === id || t.label === id || t.language === id || String(t.index) === id); await coord.switchSubtitleTrack(m ? lbl(m) : id); }
  };

  on<{ command?: string; positionSec?: number; subtitleTrack?: string; audioTrack?: string; rate?: number }>('sbc-player-action', async (d) => {
    const cmd = d.command, pb = app.playback, cur = selectPlaybackState(pb);
    if (cmd === 'toggle-play') {
      if (!hasPlayableSource(cur, app.getLastPlaybackInfo?.())) return tr('playback:toggle_blocked', { itemId: cur.item?.id ?? null });
      (cur.status === PLAYBACK_STATUS.PLAYING ? pb.pause : pb.play)();
    } else if (cmd === 'seek-back' || cmd === 'seek-forward') pb.seek(cur.positionSec + (cmd === 'seek-forward' ? 10 : -10));
    else if (cmd === 'seek' && typeof d.positionSec === 'number') pb.seek(d.positionSec);
    else if (cmd === 'set-subtitle' && d.subtitleTrack) await switchTrack('subtitle', d.subtitleTrack);
    else if (cmd === 'set-audio' && d.audioTrack) await switchTrack('audio', d.audioTrack);
    else if (cmd === 'set-rate' && d.rate !== undefined) pb.setPlaybackRate(d.rate);
    else if (cmd === 'download' && cur.item) await queueOffline(cur.item);
    else if (cmd === 'skip') pb.skipActiveSegment();
    else if (cmd === 'play-next' && typeof cur.upNextItem?.['id'] === 'string') await app.playItem(cur.upNextItem['id']);
  }, true);

  on<{ positionSec?: number }>('sbc-player-timeupdate', (d) => { if (typeof d?.positionSec === 'number') app.playback.seek(d.positionSec); });
  on<{ url?: string; streamGatewayUrl?: string }>('sbc-player-open-url', async (d) => {
    if (!d?.url) return;
    await app.playNetworkUrl(d.url, { ...(d.streamGatewayUrl !== undefined ? { streamGatewayUrl: d.streamGatewayUrl } : {}), autoplay: true }); renderView();
  });
  on<{ autoplayNext?: boolean }>('sbc-autoplay-change', (d) => {
    const value = Boolean(d?.autoplayNext); app.store.dispatch('SETTINGS/UPDATE', { autoplayNext: value }); tr('settings:change', { key: 'autoplayNext', value });
  });

  on<{ isLive?: boolean; autoplayNext?: boolean }>('sbc-player-ended', async (d) => {
    const upNext = selectPlaybackState(app.playback).upNextItem;
    app.playback.complete();
    if (d?.isLive || d?.autoplayNext === false) return;
    if (d?.autoplayNext === true && typeof upNext?.['id'] === 'string') { await app.playItem(upNext['id']); return; }
    nav('/end-slate');
  }, true);
  on('sbc-live-ended', () => { notify('Live broadcast ended.'); nav('/live-tv'); }, true);

  on<{ action?: string; id?: string; item?: { id?: string } }>('sbc-endslate-action', async (d) => {
    if ((d.action === 'play-next' || d.action === 'replay') && d.item?.id) await app.playItem(d.item.id);
    else if (d.action === 'select-similar' && d.id) await app.openItemDetails(d.id);
    else if (d.action === NAV_ACTION.BACK) nav('/');
  }, true);
  on<Partial<SubtitleStyleOptions>>('sbc-subtitle-style-change', (d) => { app.playback.setSubtitleStyle(d); tr('settings:subtitle_style_change', d); }, true);
  on<{ query?: string }>('sbc-search', (d) => { void app.searchCatalog(d.query ?? ''); });

  on<{ key?: string; value?: unknown }>('sbc-setting-change', (d) => {
    if (!d.key) return;
    if (d.key === 'appLanguage') app.setLocale(String(d.value ?? 'en-US'));
    else { app.store.dispatch('SETTINGS/UPDATE', { [d.key]: d.value }); tr('settings:change', d); }
  });
  on<{ action?: string }>('sbc-privacy-action', async ({ action }) => {
    if (action === 'clear-watch-history') await app.clearWatchHistory();
    else if (action === 'clear-search-history') app.clearSearchHistory();
    else if (action === 'do-not-sell') app.setDoNotSell(true);
  }, true);

  on<{ action?: string }>('sbc-error-recovery', (d) => {
    tr('error:recovery', d); app.errorManager.clear();
    if (d.action === 'retry') {
      const r = app.router.getCurrent(), id = r.matched?.view === APP_VIEW_ID.PLAYER ? r.params['id'] : undefined;
      if (typeof id === 'string' && id) { void app.hydratePlayerRoute(id); return; }
    }
    nav(d.action === 'reauth' ? '/auth' : '/');
  });
  on<{ id?: string }>('sbc-dismiss-notification', (d) => { app.store.dispatch('NOTIFICATION/DISMISS', d.id); });
  bindEcosystemEvents(app, rootContainer, on, renderView); return unbind;
};

import { PLAYER_TRACK_KIND } from '@openwebclient/app-kit/player';
import { APP_VIEW_ID } from '@openwebclient/app-kit/routing';
import type { MediaEpisode } from '@openwebclient/data-types';
import type { SubtitleStyleOptions } from '@openwebclient/media-core';
import { selectLibrariesFromStore, selectPlaybackState } from '#selectors';
import {
  NAV_ACTION,
  PLAYBACK_STATUS,
  type ComposerApp,
} from '#types';
import { hasPlayableSource } from '#utils';
import { bindEcosystemEvents } from './bindEcosystemEvents.ts';
import { createBinderActions, createEventBinder, postSw } from './eventBinder.ts';
import { SBC_EVENT } from './sbcEventRegistry.ts';
import { switchPlayerTrack } from './switchPlayerTrack.ts';

/** Binds all sbc-* CustomEvents on rootContainer to composer domain actions and returns a symmetric unbind callback. */
export const bindViewEvents = (app: ComposerApp, rootContainer: EventTarget, renderView: () => void): (() => void) => {
  const { on, unbind } = createEventBinder(rootContainer, renderView);
  const { tr, nav, notify } = createBinderActions(app);
  on<{ path?: string }>(SBC_EVENT.NAVIGATE, (d) => nav(d.path || '/'));
  on<{ path?: string }>(SBC_EVENT.DETAILS_BREADCRUMB, (d) => { if (d?.path) nav(d.path); });

  on<{ action?: string; item?: { id: string; title?: string } }>(SBC_EVENT.HERO_ACTION, ({ action, item }) => {
    if (!item) return;
    void (action === 'play' ? app.playItem(item.id) : action === 'details' ? app.openItemDetails(item.id) : action === 'watchlist' ? app.toggleWatchlist(item) : 0);
  });
  on<{ id?: string; item?: { id?: string; rating?: string } }>(SBC_EVENT.SELECT_ITEM, (d) => {
    if (!d?.id) return;
    const isLib = d.item?.rating === 'LIB' || selectLibrariesFromStore(app.store).some((l) => l.id === d.id);
    void (isLib ? app.openLibraryDetails(d.id) : app.openItemDetails(d.id));
  });

  const queueOffline = async (item: { id: string; title?: string }): Promise<void> => {
    const entry = await app.downloads.queueDownload({ id: item.id, title: item.title || item.id });
    postSw('CACHE_OFFLINE_MEDIA', entry.downloadUrl); tr('downloads:queue', { itemId: item.id }); notify('Saved.');
  };
  on<{ action?: string; item?: MediaEpisode & { id: string; title: string; type?: string; seriesId?: string; episodes?: MediaEpisode[]; collectionItems?: Array<{ id: string }> } }>(SBC_EVENT.DETAILS_ACTION, async ({ action, item }) => {
    if (!item) return;
    const isEp = item['kind'] === 'EPISODE' || item.type === 'Episode' || Boolean(item.seriesId);
    if (action === 'play') await (isEp ? app.playEpisode(item, item) : item.episodes?.[0] ? app.playEpisode(item, item.episodes[0]) : app.playItem(item.collectionItems?.[0]?.id || item.id));
    else if (action === 'watchlist') await app.toggleWatchlist(item);
    else if (action === 'download') { await queueOffline(item); renderView(); }
  });

  on<{ item?: { id?: string; episodes?: MediaEpisode[] }; episode?: MediaEpisode }>(SBC_EVENT.SELECT_EPISODE, (d) => { if (d?.episode?.id) void app.playEpisode(d.item, d.episode); });

  on<{ command?: string; positionSec?: number; subtitleTrack?: string; audioTrack?: string; rate?: number }>(SBC_EVENT.PLAYER_ACTION, async (d) => {
    const cmd = d.command, pb = app.playback, cur = selectPlaybackState(pb);
    if (cmd === 'toggle-play') {
      if (!hasPlayableSource(cur, app.getLastPlaybackInfo?.())) return tr('playback:toggle_blocked', { itemId: cur.item?.id ?? null });
      (cur.status === PLAYBACK_STATUS.PLAYING ? pb.pause : pb.play)();
    } else if (cmd === 'seek-back' || cmd === 'seek-forward') pb.seek(cur.positionSec + (cmd === 'seek-forward' ? 10 : -10));
    else if (cmd === 'seek' && typeof d.positionSec === 'number') pb.seek(d.positionSec);
    else if (cmd === 'set-subtitle' && d.subtitleTrack) await switchPlayerTrack(app, rootContainer, PLAYER_TRACK_KIND.SUBTITLE, d.subtitleTrack);
    else if (cmd === 'set-audio' && d.audioTrack) await switchPlayerTrack(app, rootContainer, PLAYER_TRACK_KIND.AUDIO, d.audioTrack);
    else if (cmd === 'set-rate' && d.rate !== undefined) pb.setPlaybackRate(d.rate);
    else if (cmd === 'download' && cur.item) await queueOffline(cur.item);
    else if (cmd === 'skip') pb.skipActiveSegment();
    else if (cmd === 'play-next' && typeof cur.upNextItem?.['id'] === 'string') await app.playItem(cur.upNextItem['id']);
  });

  on<{ positionSec?: number }>(SBC_EVENT.PLAYER_TIMEUPDATE, (d) => { if (typeof d?.positionSec === 'number') app.playback.seek(d.positionSec); });
  on<{ url?: string; streamGatewayUrl?: string }>(SBC_EVENT.PLAYER_OPEN_URL, async (d) => {
    if (!d?.url) return;
    await app.playNetworkUrl(d.url, { ...(d.streamGatewayUrl !== undefined ? { streamGatewayUrl: d.streamGatewayUrl } : {}), autoplay: true }); renderView();
  });
  on<{ autoplayNext?: boolean }>(SBC_EVENT.AUTOPLAY_CHANGE, (d) => {
    const value = Boolean(d?.autoplayNext); app.store.dispatch('SETTINGS/UPDATE', { autoplayNext: value }); tr('settings:change', { key: 'autoplayNext', value });
  });

  on<{ isLive?: boolean; autoplayNext?: boolean }>(SBC_EVENT.PLAYER_ENDED, async (d) => {
    const upNext = selectPlaybackState(app.playback).upNextItem;
    app.playback.complete();
    if (d?.isLive || d?.autoplayNext === false) return;
    if (d?.autoplayNext === true && typeof upNext?.['id'] === 'string') { await app.playItem(upNext['id']); return; }
    nav('/end-slate');
  }, true);
  on(SBC_EVENT.LIVE_ENDED, () => { notify('Live broadcast ended.'); nav('/live-tv'); }, true);

  on<{ action?: string; id?: string; item?: { id?: string } }>(SBC_EVENT.ENDSLATE_ACTION, async (d) => {
    if ((d.action === 'play-next' || d.action === 'replay') && d.item?.id) await app.playItem(d.item.id);
    else if (d.action === 'select-similar' && d.id) await app.openItemDetails(d.id);
    else if (d.action === NAV_ACTION.BACK) nav('/');
  }, true);
  on<Partial<SubtitleStyleOptions>>(SBC_EVENT.SUBTITLE_STYLE_CHANGE, (d) => { app.playback.setSubtitleStyle(d); tr('settings:subtitle_style_change', d); }, true);
  on<{ query?: string }>(SBC_EVENT.SEARCH, (d) => { void app.searchCatalog(d.query ?? ''); });

  on<{ key?: string; value?: unknown }>(SBC_EVENT.SETTING_CHANGE, (d) => {
    if (!d.key) return;
    if (d.key === 'appLanguage') app.setLocale(String(d.value ?? 'en-US'));
    else { app.store.dispatch('SETTINGS/UPDATE', { [d.key]: d.value }); tr('settings:change', d); }
  });
  on<{ action?: string }>(SBC_EVENT.PRIVACY_ACTION, async ({ action }) => {
    if (action === 'clear-watch-history') await app.clearWatchHistory();
    else if (action === 'clear-search-history') app.clearSearchHistory();
    else if (action === 'do-not-sell') app.setDoNotSell(true);
  }, true);

  on<{ action?: string }>(SBC_EVENT.ERROR_RECOVERY, (d) => {
    tr('error:recovery', d); app.errorManager.clear();
    if (d.action === 'retry') {
      const r = app.router.getCurrent(), id = r.matched?.view === APP_VIEW_ID.PLAYER ? r.params['id'] : undefined;
      if (typeof id === 'string' && id) { void app.hydratePlayerRoute(id); return; }
    }
    nav(d.action === 'reauth' ? '/settings?tab=servers&reauth=1' : '/');
  });
  on<{ id?: string }>(SBC_EVENT.DISMISS_NOTIFICATION, (d) => { app.store.dispatch('NOTIFICATION/DISMISS', d.id); });
  bindEcosystemEvents(app, rootContainer, on, renderView); return unbind;
};

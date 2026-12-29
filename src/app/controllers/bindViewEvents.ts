import type { MediaEpisode } from '@openwebclient/backend-contract';
import type { SubtitleStyleOptions } from '@openwebclient/media-core';
import { selectLibrariesFromStore, selectPlaybackState } from '#selectors';
import type { ComposerApp } from '#types';
import { hasPlayableSource } from '#utils';
import { bindEcosystemEvents } from './bindEcosystemEvents.ts';
import { createBinderActions, createEventBinder, postSw } from './eventBinder.ts';

/** Binds all sbc-* CustomEvents on rootContainer to composer domain actions and returns a symmetric unbind callback. */
export const bindViewEvents = (
  app: ComposerApp,
  rootContainer: EventTarget,
  renderView: () => void,
): () => void => {
  const { on, unbind } = createEventBinder(rootContainer, renderView);
  const { tr, nav, notify } = createBinderActions(app);

  on<{ path?: string }>('sbc-navigate', (d) => nav(d.path || '/'));
  on<{ path?: string }>('sbc-details-breadcrumb', (d) => { if (d?.path) nav(d.path); });

  on<{ action?: string; item?: { id: string; title?: string } }>('sbc-hero-action', (d) => {
    const it = d.item;
    if (!it) return;
    if (d.action === 'play') void app.playItem(it.id);
    else if (d.action === 'details') void app.openItemDetails(it.id);
    else if (d.action === 'watchlist') void app.toggleWatchlist(it);
  });

  on<{ id?: string; item?: { id?: string; rating?: string } }>('sbc-select-item', (d) => {
    if (!d?.id) return;
    const isLib = d.item?.rating === 'LIB' || selectLibrariesFromStore(app.store).some((l) => l.id === d.id);
    void (isLib ? app.openLibraryDetails(d.id) : app.openItemDetails(d.id));
  });

  const queueOffline = async (item: { id: string; title?: string }): Promise<void> => {
    const entry = await app.downloads.queueDownload({ id: item.id, title: item.title || item.id });
    postSw('CACHE_OFFLINE_MEDIA', entry.downloadUrl);
    tr('downloads:queue', { itemId: item.id });
    notify('Saved offline.');
  };

  on<{ action?: string; item?: { id: string; title: string; episodes?: MediaEpisode[]; collectionItems?: Array<{ id: string }> } }>('sbc-details-action', async (d) => {
    const it = d.item;
    if (!it) return;
    if (d.action === 'play') {
      const firstEpisode = Array.isArray(it.episodes) && it.episodes.length > 0 ? it.episodes[0] : null;
      if (firstEpisode) await app.playEpisode(it, firstEpisode);
      else await app.playItem(it.collectionItems?.[0]?.id || it.id);
    } else if (d.action === 'watchlist') await app.toggleWatchlist(it);
    else if (d.action === 'download') { await queueOffline(it); renderView(); }
  });

  on<{ item?: { id?: string; episodes?: MediaEpisode[] }; episode?: MediaEpisode }>('sbc-select-episode', async (d) => {
    if (d?.episode?.id) await app.playEpisode(d.item, d.episode);
  });

  on<{ command?: string; positionSec?: number; subtitleTrack?: string; audioTrack?: string; rate?: number }>(
    'sbc-player-action',
    async (d) => {
      const cmd = d.command, pb = app.playback, cur = selectPlaybackState(pb);
      if (cmd === 'toggle-play') {
        if (!hasPlayableSource(cur, app.getLastPlaybackInfo?.())) {
          tr('playback:toggle_blocked', { itemId: cur.item?.id ?? null });
          return;
        }
        (cur.status === 'playing' ? pb.pause : pb.play)();
      }
      else if (cmd === 'seek-back' || cmd === 'seek-forward') pb.seek(cur.positionSec + (cmd === 'seek-forward' ? 10 : -10));
      else if (cmd === 'seek' && typeof d.positionSec === 'number') pb.seek(d.positionSec);
      else if (cmd === 'set-subtitle' && d.subtitleTrack) pb.setSubtitleTrack(d.subtitleTrack);
      else if (cmd === 'set-audio' && d.audioTrack) pb.setAudioTrack(d.audioTrack);
      else if (cmd === 'set-rate' && d.rate !== undefined) pb.setPlaybackRate(d.rate);
      else if (cmd === 'download' && cur.item) await queueOffline(cur.item);
      else if (cmd === 'skip') pb.skipActiveSegment();
      else if (cmd === 'play-next' && typeof cur.upNextItem?.['id'] === 'string') await app.playItem(cur.upNextItem['id']);
    },
    true,
  );

  on<{ positionSec?: number }>('sbc-player-timeupdate', (d) => {
    if (typeof d?.positionSec === 'number') app.playback.seek(d.positionSec);
  });

  on<{ url?: string; streamGatewayUrl?: string }>('sbc-player-open-url', async (d) => {
    if (!d?.url) return;
    await app.playNetworkUrl(d.url, { ...(d.streamGatewayUrl !== undefined ? { streamGatewayUrl: d.streamGatewayUrl } : {}), autoplay: true });
    renderView();
  });

  on<{ autoplayNext?: boolean }>('sbc-autoplay-change', (d) => {
    const value = Boolean(d?.autoplayNext);
    app.store.dispatch('SETTINGS/UPDATE', { autoplayNext: value });
    tr('settings:change', { key: 'autoplayNext', value });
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
    else if (d.action === 'back') nav('/');
  }, true);

  on<Partial<SubtitleStyleOptions>>('sbc-subtitle-style-change', (d) => {
    app.playback.setSubtitleStyle(d);
    tr('settings:subtitle_style_change', d);
  }, true);

  on<{ query?: string }>('sbc-search', (d) => { void app.searchCatalog(d.query ?? ''); });

  on<{ key?: string; value?: unknown }>('sbc-setting-change', (d) => {
    if (!d.key) return;
    if (d.key === 'appLanguage') app.setLocale(String(d.value ?? 'en-US'));
    else { app.store.dispatch('SETTINGS/UPDATE', { [d.key]: d.value }); tr('settings:change', d); }
  });

  on<{ action?: string }>('sbc-privacy-action', async (d) => {
    if (d.action === 'clear-watch-history') await app.clearWatchHistory();
    else if (d.action === 'clear-search-history') app.clearSearchHistory();
    else if (d.action === 'do-not-sell') app.setDoNotSell(true);
  }, true);

  on<{ action?: string }>('sbc-error-recovery', (d) => {
    tr('error:recovery', d);
    app.errorManager.clear();
    if (d.action === 'retry') {
      const route = app.router.getCurrent();
      const itemId = route.matched?.view === 'player' ? route.params['id'] : undefined;
      if (typeof itemId === 'string' && itemId) { void app.hydratePlayerRoute(itemId); return; }
    }
    nav(d.action === 'reauth' ? '/auth' : '/');
  });

  on<{ id?: string }>('sbc-dismiss-notification', (d) => { app.store.dispatch('NOTIFICATION/DISMISS', d.id); });

  bindEcosystemEvents(app, rootContainer, on, renderView);
  return unbind;
};

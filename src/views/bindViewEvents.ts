import type { MediaEpisode, SubtitleStyleOptions } from 'shared-browser-client-components';
import type { ComposerApp } from '../types.ts';
import { bindEcosystemEvents } from './bindEcosystemEvents.ts';

export function bindViewEvents(
  app: ComposerApp,
  rootContainer: EventTarget,
  renderView: () => void,
): () => void {
  const listeners: Array<[string, EventListener]> = [];
  const on = <T>(eventName: string, handler: (detail: T) => void | Promise<void>) => {
    const wrapped: EventListener = (ev) => {
      void handler((ev as CustomEvent<T>).detail);
    };
    rootContainer.addEventListener(eventName, wrapped);
    listeners.push([eventName, wrapped]);
  };

  on<{ path?: string }>('sbc-navigate', (d) => { app.router.navigate(d.path || '/'); });

  on<{ action?: string; item?: { id: string; title?: string } }>('sbc-hero-action', (d) => {
    if (!d.item) return;
    if (d.action === 'play') void app.playItem(d.item.id);
    else if (d.action === 'details') void app.openItemDetails(d.item.id);
    else if (d.action === 'watchlist') void app.toggleWatchlist(d.item);
  });

  on<{ id?: string }>('sbc-select-item', (d) => {
    if (d.id) void app.openItemDetails(d.id);
  });

  on<{ action?: string; item?: { id: string; title: string } }>('sbc-details-action', async (d) => {
    if (!d.item) return;
    if (d.action === 'play') await app.playItem(d.item.id);
    else if (d.action === 'watchlist') await app.toggleWatchlist(d.item);
    else if (d.action === 'download') {
      await app.downloads.queueDownload(d.item);
      app.telemetry?.track('downloads:queue', { itemId: d.item.id });
      app.store.dispatch('NOTIFICATION/PUSH', { message: `Saved offline: ${d.item.title}` });
      renderView();
    }
  });

  on<{ item?: { id?: string; episodes?: MediaEpisode[] }; episode?: MediaEpisode }>(
    'sbc-select-episode',
    async (d) => {
      if (d?.episode?.id) await app.playEpisode(d.item, d.episode);
    },
  );

  on<{ command?: string; positionSec?: number; subtitleTrack?: string; audioTrack?: string; rate?: number }>(
    'sbc-player-action',
    async (d) => {
      const cmd = d.command;
      const cur = app.playback.getState();

      if (cmd === 'toggle-play') {
        if (cur.status === 'playing') app.playback.pause();
        else app.playback.play();
      } else if (cmd === 'seek-back') app.playback.seek(cur.positionSec - 10);
      else if (cmd === 'seek-forward') app.playback.seek(cur.positionSec + 10);
      else if (cmd === 'seek' && typeof d.positionSec === 'number') app.playback.seek(d.positionSec);
      else if (cmd === 'set-subtitle' && d.subtitleTrack) app.playback.setSubtitleTrack(d.subtitleTrack);
      else if (cmd === 'set-audio' && d.audioTrack) app.playback.setAudioTrack(d.audioTrack);
      else if (cmd === 'set-rate' && d.rate !== undefined) app.playback.setPlaybackRate(d.rate);
      else if (cmd === 'download' && cur.item) {
        await app.downloads.queueDownload({ id: cur.item.id, title: cur.item.title || cur.item.id });
        app.telemetry?.track('downloads:queue', { itemId: cur.item.id });
        app.store.dispatch('NOTIFICATION/PUSH', { message: `Saved offline: ${cur.item.title ?? ''}` });
      } else if (cmd === 'skip') app.playback.skipActiveSegment();
      else if (cmd === 'play-next' && typeof cur.upNextItem?.['id'] === 'string') {
        await app.playItem(cur.upNextItem['id']);
      }

      renderView();
    },
  );

  on<{ positionSec?: number }>('sbc-player-timeupdate', (d) => {
    if (typeof d?.positionSec === 'number') app.playback.seek(d.positionSec);
  });

  on<{ url?: string; streamGatewayUrl?: string }>('sbc-player-open-url', async (d) => {
    if (d?.url) {
      await app.playNetworkUrl(d.url, { streamGatewayUrl: d.streamGatewayUrl, autoplay: true });
      renderView();
    }
  });

  on<{ isLive?: boolean }>('sbc-player-ended', (d) => {
    app.playback.complete();
    if (!d?.isLive) app.router.navigate('/end-slate');
    renderView();
  });

  on('sbc-live-ended', () => {
    app.store.dispatch('NOTIFICATION/PUSH', { message: 'Live broadcast ended.' });
    app.router.navigate('/live-tv');
    renderView();
  });

  on<{ action?: string; id?: string; item?: { id?: string } }>('sbc-endslate-action', async (d) => {
    if ((d.action === 'play-next' || d.action === 'replay') && d.item?.id) await app.playItem(d.item.id);
    else if (d.action === 'select-similar' && d.id) await app.openItemDetails(d.id);
    else if (d.action === 'back') app.router.navigate('/');
    renderView();
  });

  on<Partial<SubtitleStyleOptions>>('sbc-subtitle-style-change', (d) => {
    app.playback.setSubtitleStyle(d);
    app.telemetry?.track('settings:subtitle_style_change', { ...d });
    renderView();
  });

  on<{ query?: string }>('sbc-search', (d) => { void app.searchCatalog(d.query ?? ''); });

  on<{ key?: string; value?: unknown }>('sbc-setting-change', (d) => {
    if (!d.key) return;
    if (d.key === 'appLanguage') app.setLocale(String(d.value ?? 'en-US'));
    else {
      app.store.dispatch('SETTINGS/UPDATE', { [d.key]: d.value });
      app.telemetry?.track('settings:change', { key: d.key, value: d.value });
    }
  });

  on<{ action?: string }>('sbc-privacy-action', async (d) => {
    if (d.action === 'clear-watch-history') await app.clearWatchHistory();
    else if (d.action === 'clear-search-history') app.clearSearchHistory();
    else if (d.action === 'do-not-sell') app.setDoNotSell(true);
    renderView();
  });

  on<{ action?: string }>('sbc-error-recovery', (d) => {
    app.telemetry?.track('error:recovery', { action: d.action });
    app.errorManager.clear();
    app.router.navigate(d.action === 'reauth' ? '/auth' : '/');
  });

  on<{ id?: string }>('sbc-dismiss-notification', (d) => {
    app.store.dispatch('NOTIFICATION/DISMISS', d.id);
  });

  const unbindEco = bindEcosystemEvents(app, rootContainer, renderView);
  return function unbindViewEvents(): void {
    unbindEco();
    for (const [eventName, handler] of listeners) {
      rootContainer.removeEventListener(eventName, handler);
    }
  };
}

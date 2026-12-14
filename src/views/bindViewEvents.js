import { bindEcosystemEvents } from './bindEcosystemEvents.js';

/**
 * Wires bubbling `sbc-*` Web Component CustomEvents back to composer actions
 * and returns a symmetric cleanup function (RFC-001 §8.2).
 */
export function bindViewEvents(app, rootContainer, renderView) {
  const listeners = [];
  const on = (eventName, handler) => {
    rootContainer.addEventListener(eventName, handler);
    listeners.push([eventName, handler]);
  };

  on('sbc-navigate', (e) => app.router.navigate(e.detail.path));

  on('sbc-hero-action', (e) => {
    if (e.detail.action === 'play') app.playItem(e.detail.item.id);
    else if (e.detail.action === 'details') app.openItemDetails(e.detail.item.id);
    else if (e.detail.action === 'watchlist') app.toggleWatchlist(e.detail.item);
  });

  on('sbc-select-item', (e) => {
    if (e.detail.id) app.openItemDetails(e.detail.id);
  });

  on('sbc-details-action', async (e) => {
    if (e.detail.action === 'play') await app.playItem(e.detail.item.id);
    else if (e.detail.action === 'watchlist') await app.toggleWatchlist(e.detail.item);
    else if (e.detail.action === 'download' && e.detail.item) {
      await app.downloads.queueDownload(e.detail.item);
      app.telemetry?.track('downloads:queue', { itemId: e.detail.item.id });
      app.store.dispatch('NOTIFICATION/PUSH', {
        message: `Saved offline: ${e.detail.item.title}`,
      });
      renderView();
    }
  });

  on('sbc-select-episode', async (e) => {
    if (e.detail?.episode?.id) {
      await app.playEpisode(e.detail.item, e.detail.episode);
    }
  });

  on('sbc-player-action', async (e) => {
    const cmd = e.detail.command;
    const cur = app.playback.getState();
    if (cmd === 'toggle-play') cur.status === 'playing' ? app.playback.pause() : app.playback.play();
    else if (cmd === 'seek-back') app.playback.seek(cur.positionSec - 10);
    else if (cmd === 'seek-forward') app.playback.seek(cur.positionSec + 10);
    else if (cmd === 'seek' && typeof e.detail.positionSec === 'number') app.playback.seek(e.detail.positionSec);
    else if (cmd === 'set-subtitle') app.playback.setSubtitleTrack(e.detail.subtitleTrack);
    else if (cmd === 'set-audio') app.playback.setAudioTrack(e.detail.audioTrack);
    else if (cmd === 'set-rate') app.playback.setPlaybackRate(e.detail.rate);
    else if (cmd === 'download' && cur.item) {
      await app.downloads.queueDownload(cur.item);
      app.telemetry?.track('downloads:queue', { itemId: cur.item.id });
      app.store.dispatch('NOTIFICATION/PUSH', { message: `Saved offline: ${cur.item.title}` });
    } else if (cmd === 'skip') app.playback.skipActiveSegment();
    else if (cmd === 'play-next' && cur.upNextItem) await app.playItem(cur.upNextItem.id);
    renderView();
  });

  on('sbc-player-timeupdate', (e) => {
    if (typeof e.detail?.positionSec === 'number') {
      app.playback.seek(e.detail.positionSec);
    }
  });

  on('sbc-player-ended', () => {
    app.playback.complete();
    renderView();
  });

  on('sbc-subtitle-style-change', (e) => {
    app.playback.setSubtitleStyle(e.detail);
    app.telemetry?.track('settings:subtitle_style_change', { ...e.detail });
    renderView();
  });

  on('sbc-search', (e) => app.searchCatalog(e.detail.query));

  on('sbc-setting-change', (e) => {
    if (e.detail.key === 'appLanguage') {
      app.setLocale(e.detail.value);
    } else {
      app.store.dispatch('SETTINGS/UPDATE', { [e.detail.key]: e.detail.value });
      app.telemetry?.track('settings:change', {
        key: e.detail.key,
        value: e.detail.value,
      });
    }
  });

  on('sbc-privacy-action', async (e) => {
    if (e.detail.action === 'clear-watch-history') await app.clearWatchHistory();
    else if (e.detail.action === 'clear-search-history') app.clearSearchHistory();
    else if (e.detail.action === 'do-not-sell') app.setDoNotSell(true);
    renderView();
  });

  on('sbc-error-recovery', (e) => {
    app.telemetry?.track('error:recovery', { action: e.detail.action });
    app.errorManager.clear();
    app.router.navigate(e.detail.action === 'reauth' ? '/auth' : '/');
  });

  on('sbc-dismiss-notification', (e) => {
    app.store.dispatch('NOTIFICATION/DISMISS', e.detail.id);
  });

  const unbindEco = bindEcosystemEvents(app, rootContainer, renderView);

  return function unbindViewEvents() {
    unbindEco();
    for (const [eventName, handler] of listeners) {
      rootContainer.removeEventListener(eventName, handler);
    }
  };
}

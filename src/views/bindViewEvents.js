/**
 * Wires bubbling `sbc-*` Web Component CustomEvents back to composer actions.
 */
export function bindViewEvents(app, rootContainer, renderView) {
  rootContainer.addEventListener('sbc-navigate', (e) => app.router.navigate(e.detail.path));

  rootContainer.addEventListener('sbc-hero-action', (e) => {
    if (e.detail.action === 'play') app.playItem(e.detail.item.id);
    else if (e.detail.action === 'details') app.openItemDetails(e.detail.item.id);
    else if (e.detail.action === 'watchlist') app.toggleWatchlist(e.detail.item);
  });

  rootContainer.addEventListener('sbc-select-item', (e) => {
    if (e.detail.id) app.openItemDetails(e.detail.id);
  });

  rootContainer.addEventListener('sbc-details-action', (e) => {
    if (e.detail.action === 'play') app.playItem(e.detail.item.id);
    else if (e.detail.action === 'watchlist') app.toggleWatchlist(e.detail.item);
  });

  rootContainer.addEventListener('sbc-player-action', async (e) => {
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
      app.store.dispatch('NOTIFICATION/PUSH', { message: `Saved offline: ${cur.item.title}` });
    } else if (cmd === 'skip') app.playback.skipActiveSegment();
    else if (cmd === 'play-next' && cur.upNextItem) await app.playItem(cur.upNextItem.id);
    renderView();
  });

  rootContainer.addEventListener('sbc-livetv-action', async (e) => {
    if (e.detail.action === 'tune') await app.playItem(e.detail.channelId);
    else if (e.detail.action === 'record') await app.scheduleRecording(e.detail);
    renderView();
  });

  rootContainer.addEventListener('sbc-syncplay-action', async (e) => {
    if (e.detail.action === 'create') await app.syncPlay.createGroup('New Watch Party');
    else if (e.detail.action === 'join') await app.syncPlay.joinGroup(e.detail.groupId);
    else if (e.detail.action === 'leave') await app.syncPlay.leaveGroup();
    else if (e.detail.action === 'play' || e.detail.action === 'pause') {
      await app.syncPlay.sendCommand(e.detail.action);
    }
    renderView();
  });

  rootContainer.addEventListener('sbc-audio-action', (e) => {
    const cmd = e.detail.command;
    if (cmd === 'toggle-play') app.audioQueue.togglePlay();
    else if (cmd === 'next') app.audioQueue.next();
    else if (cmd === 'prev') app.audioQueue.prev();
    else if (cmd === 'shuffle') app.audioQueue.toggleShuffle();
    else if (cmd === 'repeat') app.audioQueue.cycleRepeat();
    renderView();
  });

  rootContainer.addEventListener('sbc-download-action', (e) => {
    if (e.detail.action === 'remove') app.downloads.removeDownload(e.detail.itemId);
    renderView();
  });

  rootContainer.addEventListener('sbc-cast-action', (e) => {
    if (e.detail.action === 'select') app.cast.selectTarget(e.detail.sessionId);
    renderView();
  });

  rootContainer.addEventListener('sbc-subtitle-style-change', (e) => {
    app.playback.setSubtitleStyle(e.detail);
    renderView();
  });

  rootContainer.addEventListener('sbc-admin-action', async (e) => {
    if (e.detail.action === 'refresh-library') await app.triggerLibraryScan();
    renderView();
  });

  rootContainer.addEventListener('sbc-search', (e) => app.searchCatalog(e.detail.query));

  rootContainer.addEventListener('sbc-profile-manage', async (e) => {
    const { action, profileId, profile } = e.detail;
    if (action === 'select') {
      await app.backend.profiles.select(profileId);
      app.store.dispatch('PROFILE/SELECT', profileId);
      app.router.navigate('/');
    } else if (action === 'create' && profile?.name) {
      await app.upsertProfile(profile);
    } else if (action === 'remove' && profileId) {
      await app.removeProfile(profileId);
    }
    renderView();
  });

  rootContainer.addEventListener('sbc-setting-change', (e) => {
    if (e.detail.key === 'appLanguage') app.setLocale(e.detail.value);
    else app.store.dispatch('SETTINGS/UPDATE', { [e.detail.key]: e.detail.value });
  });

  rootContainer.addEventListener('sbc-privacy-action', async (e) => {
    if (e.detail.action === 'clear-watch-history') await app.clearWatchHistory();
    renderView();
  });

  rootContainer.addEventListener('sbc-error-recovery', (e) => {
    app.errorManager.clear();
    app.router.navigate(e.detail.action === 'reauth' ? '/auth' : '/');
  });

  rootContainer.addEventListener('sbc-dismiss-notification', (e) => {
    app.store.dispatch('NOTIFICATION/DISMISS', e.detail.id);
  });
}

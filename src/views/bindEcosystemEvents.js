/**
 * Wires ecosystem & account `sbc-*` events with telemetry tracking
 * and returns a symmetric teardown function.
 */
export function bindEcosystemEvents(app, rootContainer, renderView) {
  const listeners = [];
  const on = (eventName, handler) => {
    rootContainer.addEventListener(eventName, handler);
    listeners.push([eventName, handler]);
  };

  on('sbc-livetv-action', async (e) => {
    if (e.detail.action === 'tune') {
      app.telemetry?.track('livetv:tune', { channelId: e.detail.channelId });
      await app.playItem(e.detail.channelId);
    } else if (e.detail.action === 'record') {
      await app.scheduleRecording(e.detail);
    } else if (e.detail.action === 'cancel-timer' && e.detail.timerId) {
      await app.cancelRecording(e.detail.timerId);
    }
    renderView();
  });

  on('sbc-syncplay-action', async (e) => {
    const { action, groupId } = e.detail;
    if (action === 'create') {
      await app.syncPlay.createGroup('New Watch Party');
      app.telemetry?.track('syncplay:create', {});
    } else if (action === 'join') {
      await app.syncPlay.joinGroup(groupId);
      app.telemetry?.track('syncplay:join', { groupId });
    } else if (action === 'leave') {
      await app.syncPlay.leaveGroup();
      app.telemetry?.track('syncplay:leave', {});
    } else if (action === 'play' || action === 'pause') {
      await app.syncPlay.sendCommand(action);
      app.telemetry?.track('syncplay:command', { command: action });
    }
    renderView();
  });

  on('sbc-audio-action', (e) => {
    const cmd = e.detail.command;
    if (cmd === 'toggle-play') app.audioQueue.togglePlay();
    else if (cmd === 'next') app.audioQueue.next();
    else if (cmd === 'prev') app.audioQueue.prev();
    else if (cmd === 'shuffle') app.audioQueue.toggleShuffle();
    else if (cmd === 'repeat') app.audioQueue.cycleRepeat();
    app.telemetry?.track('audio:command', { command: cmd });
    renderView();
  });

  on('sbc-download-action', (e) => {
    if (e.detail.action === 'remove') {
      app.downloads.removeDownload(e.detail.itemId);
      app.telemetry?.track('downloads:remove', { itemId: e.detail.itemId });
    }
    renderView();
  });

  on('sbc-cast-action', async (e) => {
    if (e.detail.action === 'select') {
      app.cast.selectTarget(e.detail.sessionId);
      app.telemetry?.track('cast:select', { sessionId: e.detail.sessionId });
    } else if (e.detail.action === 'command' && e.detail.command) {
      await app.cast.sendCommand(e.detail.command);
      app.telemetry?.track('cast:command', {
        sessionId: e.detail.sessionId,
        command: e.detail.command,
      });
    }
    renderView();
  });

  on('sbc-admin-action', async (e) => {
    if (e.detail.action === 'refresh-library') await app.triggerLibraryScan();
    renderView();
  });

  on('sbc-profile-manage', async (e) => {
    const { action, profileId, profile } = e.detail;
    if (action === 'select' && profileId) await app.selectProfile(profileId);
    else if (action === 'create' && profile?.name) await app.upsertProfile(profile);
    else if (action === 'remove' && profileId) await app.removeProfile(profileId);
    renderView();
  });

  on('sbc-pin-verify', (e) => {
    app.verifyMaturityPin(e.detail.pin);
    renderView();
  });

  on('sbc-auth-submit', async (e) => {
    await app.submitAuth(e.detail);
    renderView();
  });

  on('sbc-plan-select', (e) => {
    app.selectPlan(e.detail.planId);
    renderView();
  });

  return function unbindEcosystemEvents() {
    for (const [eventName, handler] of listeners) {
      rootContainer.removeEventListener(eventName, handler);
    }
  };
}

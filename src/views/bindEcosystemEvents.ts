import type { ProfileRecord } from 'shared-browser-client-components';
import type { ComposerApp } from '../types.ts';
import { bindJellyfinEvents } from './bindJellyfinEvents.ts';
import { bindLifecycleAndConsumerEvents } from './bindLifecycleAndConsumerEvents.ts';
import { createEventBinder } from './eventBinder.ts';

export function bindEcosystemEvents(
  app: ComposerApp,
  rootContainer: EventTarget,
  renderView: () => void,
): () => void {
  const { on, unbind } = createEventBinder(rootContainer, renderView);

  on<{ action?: string; channelId?: string; streamUrl?: string; programId?: string; timerId?: string; name?: string }>(
    'sbc-livetv-action',
    async (d) => {
      if (d.action === 'tune' && d.streamUrl) {
        app.telemetry?.track('livetv:tune', { channelId: d.channelId, iptv: true });
        await app.playNetworkUrl(d.streamUrl, { title: d.name || d.channelId, isLive: true });
      } else if (d.action === 'tune' && d.channelId) {
        app.telemetry?.track('livetv:tune', { channelId: d.channelId });
        await app.playItem(d.channelId);
      } else if (d.action === 'record') await app.scheduleRecording(d);
      else if (d.action === 'cancel-timer' && d.timerId) await app.cancelRecording(d.timerId);
    },
    true,
  );

  on<{ action?: string; groupId?: string }>('sbc-syncplay-action', async ({ action, groupId }) => {
    if (action === 'create') {
      await app.syncPlay.createGroup('New Watch Party');
      app.telemetry?.track('syncplay:create', {});
    } else if (action === 'join' && groupId) {
      await app.syncPlay.joinGroup(groupId);
      app.telemetry?.track('syncplay:join', { groupId });
    } else if (action === 'leave') {
      await app.syncPlay.leaveGroup();
      app.telemetry?.track('syncplay:leave', {});
    } else if (action === 'play' || action === 'pause') {
      await app.syncPlay.sendCommand(action);
      app.telemetry?.track('syncplay:command', { command: action });
    }
  }, true);

  on<{ command?: string }>('sbc-audio-action', ({ command }) => {
    if (command === 'toggle-play') app.audioQueue.togglePlay();
    else if (command === 'next') app.audioQueue.next();
    else if (command === 'prev') app.audioQueue.prev();
    else if (command === 'shuffle') app.audioQueue.toggleShuffle();
    else if (command === 'repeat') app.audioQueue.cycleRepeat();
    app.telemetry?.track('audio:command', { command });
  }, true);

  on<{ action?: string; itemId?: string }>('sbc-download-action', (d) => {
    if (d.action === 'remove' && d.itemId) {
      app.downloads.removeDownload(d.itemId);
      app.telemetry?.track('downloads:remove', { itemId: d.itemId });
    }
  }, true);

  on<{ action?: string; sessionId?: string; command?: string }>('sbc-cast-action', async (d) => {
    if (d.action === 'select' && d.sessionId) {
      app.cast.selectTarget(d.sessionId);
      app.telemetry?.track('cast:select', { sessionId: d.sessionId });
    } else if (d.action === 'command' && d.command) {
      await app.cast.sendCommand(d.command);
      app.telemetry?.track('cast:command', { sessionId: d.sessionId, command: d.command });
    }
  }, true);

  on<{ action?: string }>('sbc-admin-action', async (d) => {
    if (d.action === 'refresh-library') await app.triggerLibraryScan();
  }, true);

  on<{ action?: string; profileId?: string; profile?: ProfileRecord }>('sbc-profile-manage', async ({ action, profileId, profile }) => {
    if (action === 'select' && profileId) await app.selectProfile(profileId);
    else if (action === 'create' && profile?.name) await app.upsertProfile(profile);
    else if (action === 'remove' && profileId) await app.removeProfile(profileId);
  }, true);

  on<{ pin?: string }>('sbc-pin-verify', (d) => { app.verifyMaturityPin(d.pin ?? ''); }, true);

  on<{ mode?: string; email?: string; password?: string; code?: string }>('sbc-auth-submit', async (d) => {
    await app.submitAuth(d);
  }, true);

  on<{ planId?: string }>('sbc-plan-select', (d) => { if (d.planId) app.selectPlan(d.planId); }, true);

  const unbindAll = [
    bindLifecycleAndConsumerEvents(app, rootContainer, renderView),
    bindJellyfinEvents(app, rootContainer, renderView),
    unbind,
  ];

  return () => { for (const fn of unbindAll) fn(); };
}

import type { ProfileRecord } from 'shared-browser-client-components';
import type { ComposerApp } from '../types.ts';
import { bindConsumerWebEvents } from './bindConsumerWebEvents.ts';
import { bindJellyfinEvents } from './bindJellyfinEvents.ts';
import { bindLifecycleEvents } from './bindLifecycleEvents.ts';

export function bindEcosystemEvents(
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

  on<{ action?: string; channelId?: string; streamUrl?: string; programId?: string; timerId?: string; name?: string }>(
    'sbc-livetv-action',
    async (detail) => {
      if (detail.action === 'tune' && detail.streamUrl) {
        app.telemetry?.track('livetv:tune', { channelId: detail.channelId, iptv: true });
        await app.playNetworkUrl(detail.streamUrl, { title: detail.name || detail.channelId, isLive: true });
      } else if (detail.action === 'tune' && detail.channelId) {
        app.telemetry?.track('livetv:tune', { channelId: detail.channelId });
        await app.playItem(detail.channelId);
      } else if (detail.action === 'record') {
        await app.scheduleRecording(detail);
      } else if (detail.action === 'cancel-timer' && detail.timerId) {
        await app.cancelRecording(detail.timerId);
      }
      renderView();
    },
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
    renderView();
  });

  on<{ command?: string }>('sbc-audio-action', (detail) => {
    const cmd = detail.command;
    if (cmd === 'toggle-play') app.audioQueue.togglePlay();
    else if (cmd === 'next') app.audioQueue.next();
    else if (cmd === 'prev') app.audioQueue.prev();
    else if (cmd === 'shuffle') app.audioQueue.toggleShuffle();
    else if (cmd === 'repeat') app.audioQueue.cycleRepeat();
    app.telemetry?.track('audio:command', { command: cmd });
    renderView();
  });

  on<{ action?: string; itemId?: string }>('sbc-download-action', (detail) => {
    if (detail.action === 'remove' && detail.itemId) {
      app.downloads.removeDownload(detail.itemId);
      app.telemetry?.track('downloads:remove', { itemId: detail.itemId });
    }
    renderView();
  });

  on<{ action?: string; sessionId?: string; command?: string }>('sbc-cast-action', async (detail) => {
    if (detail.action === 'select' && detail.sessionId) {
      app.cast.selectTarget(detail.sessionId);
      app.telemetry?.track('cast:select', { sessionId: detail.sessionId });
    } else if (detail.action === 'command' && detail.command) {
      await app.cast.sendCommand(detail.command);
      app.telemetry?.track('cast:command', {
        sessionId: detail.sessionId,
        command: detail.command,
      });
    }
    renderView();
  });

  on<{ action?: string }>('sbc-admin-action', async (detail) => {
    if (detail.action === 'refresh-library') await app.triggerLibraryScan();
    renderView();
  });

  on<{ action?: string; profileId?: string; profile?: ProfileRecord }>(
    'sbc-profile-manage',
    async ({ action, profileId, profile }) => {
      if (action === 'select' && profileId) await app.selectProfile(profileId);
      else if (action === 'create' && profile?.name) await app.upsertProfile(profile);
      else if (action === 'remove' && profileId) await app.removeProfile(profileId);
      renderView();
    },
  );

  on<{ pin?: string }>('sbc-pin-verify', (detail) => {
    app.verifyMaturityPin(detail.pin ?? '');
    renderView();
  });

  on<{ mode?: string; email?: string; password?: string; code?: string }>(
    'sbc-auth-submit',
    async (detail) => {
      await app.submitAuth(detail);
      renderView();
    },
  );

  on<{ planId?: string }>('sbc-plan-select', (detail) => {
    if (detail.planId) app.selectPlan(detail.planId);
    renderView();
  });

  const unbindLifecycle = bindLifecycleEvents(app, rootContainer, renderView);
  const unbindJellyfin = bindJellyfinEvents(app, rootContainer, renderView);
  const unbindConsumerWeb = bindConsumerWebEvents(app, rootContainer, renderView);

  return function unbindEcosystemEvents(): void {
    unbindConsumerWeb();
    unbindJellyfin();
    unbindLifecycle();
    for (const [eventName, handler] of listeners) {
      rootContainer.removeEventListener(eventName, handler);
    }
  };
}

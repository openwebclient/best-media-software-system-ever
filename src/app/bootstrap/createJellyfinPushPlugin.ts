import type { PluginDescriptor, ReactiveStore } from '@openwebclient/core';
import type { PlaybackEngine } from '@openwebclient/media-core';
import { STORE_ACTIONS, type ComposerState } from '#types';
import { isRecord, readOptNumber, readOptString } from '#utils';
import { JELLYFIN_PLAYSTATE_COMMAND, JELLYFIN_PUSH_CHANNEL } from './jellyfinPushChannels.ts';

/** Dependencies wired into the real-time Jellyfin WebSocket push plugin. */
export interface JellyfinPushPluginOptions {
  playback: PlaybackEngine;
  store: ReactiveStore<ComposerState>;
  onLibraryChanged?: () => void | Promise<void>;
  onSyncPlayPush?: () => void | Promise<void>;
}

/** EventBus plugin bridging real-time Jellyfin `/socket` pushes into playback, notifications, and catalog hydration. */
export const createJellyfinPushPlugin = ({ playback, store, onLibraryChanged, onSyncPlayPush }: JellyfinPushPluginOptions): PluginDescriptor => {
  return {
    name: 'jellyfin-push',
    install(ctx) {
      const bus = ctx?.eventBus;
      if (!bus) return;

      const notify = (message: string) => store.dispatch(STORE_ACTIONS.NOTIFICATION_PUSH, { message });
      const unsubs = [
        bus.on(JELLYFIN_PUSH_CHANNEL.PLAYSTATE, (raw: unknown) => {
          const cmd = readOptString(raw, 'Command');
          const ticks = readOptNumber(raw, 'SeekPositionTicks');
          if (cmd === JELLYFIN_PLAYSTATE_COMMAND.PAUSE) playback.pause();
          else if (cmd === JELLYFIN_PLAYSTATE_COMMAND.UNPAUSE) playback.play();
          else if (cmd === JELLYFIN_PLAYSTATE_COMMAND.STOP) playback.stop();
          else if (cmd === JELLYFIN_PLAYSTATE_COMMAND.SEEK && ticks !== undefined) playback.seek(Math.max(0, ticks / 10_000_000));
        }),
        bus.on(JELLYFIN_PUSH_CHANNEL.COMMAND, (raw: unknown) => {
          const args = isRecord(raw) ? raw['Arguments'] : undefined;
          notify(`Server: ${readOptString(args, 'Text') || readOptString(raw, 'Name') || 'Remote command received'}`);
        }),
        bus.on(JELLYFIN_PUSH_CHANNEL.SYNCPLAY, () => { void onSyncPlayPush?.(); }),
        bus.on(JELLYFIN_PUSH_CHANNEL.LIBRARY_CHANGED, () => { notify('Library updated on media server.'); void onLibraryChanged?.(); }),
      ];

      return () => { for (const u of unsubs) u(); };
    },
  };
};

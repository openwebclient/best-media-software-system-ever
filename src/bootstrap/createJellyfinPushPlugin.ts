import type {
  PlaybackEngine,
  PluginDescriptor,
  ReactiveStore,
} from 'shared-browser-client-components';
import type { ComposerState } from '../types.ts';

/** Dependencies wired into the real-time Jellyfin WebSocket push plugin. */
export interface JellyfinPushPluginOptions {
  playback: PlaybackEngine;
  store: ReactiveStore<ComposerState>;
  onLibraryChanged?: () => void | Promise<void>;
  onSyncPlayPush?: () => void | Promise<void>;
}

/**
 * EventBus plugin bridging real-time Jellyfin `/socket` server pushes
 * (`Playstate`, `GeneralCommand`, `SyncPlay`, `LibraryChanged`) into the
 * composer playback engine, notifications, and catalog hydration.
 */
export function createJellyfinPushPlugin({
  playback,
  store,
  onLibraryChanged,
  onSyncPlayPush,
}: JellyfinPushPluginOptions): PluginDescriptor {
  return {
    name: 'jellyfin-push',
    install(context) {
      const eventBus = context?.eventBus;
      if (!eventBus) return;

      const unsubs: Array<() => void> = [
        eventBus.on('jellyfin:playstate', (raw: unknown) => {
          const data = (raw && typeof raw === 'object' ? raw : {}) as {
            Command?: string;
            SeekPositionTicks?: number;
          };
          const cmd = String(data.Command || '');
          if (cmd === 'Pause') playback.pause();
          else if (cmd === 'Unpause') playback.play();
          else if (cmd === 'Stop') playback.stop();
          else if (cmd === 'Seek' && typeof data.SeekPositionTicks === 'number') {
            playback.seek(Math.max(0, data.SeekPositionTicks / 10_000_000));
          }
        }),
        eventBus.on('jellyfin:command', (raw: unknown) => {
          const data = (raw && typeof raw === 'object' ? raw : {}) as {
            Name?: string;
            Arguments?: { Text?: string };
          };
          const msg = data.Arguments?.Text || data.Name || 'Remote command received';
          store.dispatch('NOTIFICATION/PUSH', { message: `Server: ${msg}` });
        }),
        eventBus.on('jellyfin:syncplay', () => {
          void onSyncPlayPush?.();
        }),
        eventBus.on('jellyfin:library-changed', () => {
          store.dispatch('NOTIFICATION/PUSH', { message: 'Library updated on media server.' });
          void onLibraryChanged?.();
        }),
      ];

      return () => {
        for (const unsub of unsubs) unsub();
      };
    },
  };
}

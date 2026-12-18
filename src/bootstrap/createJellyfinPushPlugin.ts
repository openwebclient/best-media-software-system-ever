import type { PlaybackEngine, PluginDescriptor, ReactiveStore } from 'shared-browser-client-components';
import type { ComposerState } from '../types.ts';

/** Dependencies wired into the real-time Jellyfin WebSocket push plugin. */
export interface JellyfinPushPluginOptions {
  playback: PlaybackEngine;
  store: ReactiveStore<ComposerState>;
  onLibraryChanged?: () => void | Promise<void>;
  onSyncPlayPush?: () => void | Promise<void>;
}

/** EventBus plugin bridging real-time Jellyfin `/socket` pushes into playback, notifications, and catalog hydration. */
export function createJellyfinPushPlugin({ playback, store, onLibraryChanged, onSyncPlayPush }: JellyfinPushPluginOptions): PluginDescriptor {
  return {
    name: 'jellyfin-push',
    install(ctx) {
      const bus = ctx?.eventBus;
      if (!bus) return;

      const unsubs = [
        bus.on('jellyfin:playstate', (raw: unknown) => {
          const d = (raw && typeof raw === 'object' ? raw : {}) as { Command?: string; SeekPositionTicks?: number };
          if (d.Command === 'Pause') playback.pause();
          else if (d.Command === 'Unpause') playback.play();
          else if (d.Command === 'Stop') playback.stop();
          else if (d.Command === 'Seek' && typeof d.SeekPositionTicks === 'number') playback.seek(Math.max(0, d.SeekPositionTicks / 10_000_000));
        }),
        bus.on('jellyfin:command', (raw: unknown) => {
          const d = (raw && typeof raw === 'object' ? raw : {}) as { Name?: string; Arguments?: { Text?: string } };
          store.dispatch('NOTIFICATION/PUSH', { message: `Server: ${d.Arguments?.Text || d.Name || 'Remote command received'}` });
        }),
        bus.on('jellyfin:syncplay', () => { void onSyncPlayPush?.(); }),
        bus.on('jellyfin:library-changed', () => { store.dispatch('NOTIFICATION/PUSH', { message: 'Library updated on media server.' }); void onLibraryChanged?.(); }),
      ];

      return () => { for (const u of unsubs) u(); };
    },
  };
}

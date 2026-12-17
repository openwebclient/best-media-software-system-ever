import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  createDefaultClientState,
  createEventBus,
  createPlaybackEngine,
  createReactiveStore,
  type EventBus,
  type PlaybackEngine,
  type ReactiveStore,
} from 'shared-browser-client-components';
import type { ComposerState } from '../../types.ts';
import { createJellyfinPushPlugin } from '../createJellyfinPushPlugin.ts';

type PlaybackSpyCall =
  | { op: 'pause' }
  | { op: 'play' }
  | { op: 'stop' }
  | { op: 'seek'; sec: number };

interface PlaybackSpy extends PlaybackEngine {
  calls: PlaybackSpyCall[];
}

function createPlaybackSpy(eventBus: EventBus): PlaybackSpy {
  const base = createPlaybackEngine({ eventBus });
  const calls: PlaybackSpyCall[] = [];
  return {
    ...base,
    calls,
    pause() { calls.push({ op: 'pause' }); return base.pause(); },
    play() { calls.push({ op: 'play' }); return base.play(); },
    stop() { calls.push({ op: 'stop' }); return base.stop(); },
    seek(sec: number) { calls.push({ op: 'seek', sec }); return base.seek(sec); },
  };
}

function createInitialComposerState(): ComposerState {
  return {
    ...createDefaultClientState(),
    libraries: [],
    liveTv: { channels: [], programs: [], timers: [] },
    adminInfo: null,
    maturityUnlocked: false,
    privacy: { doNotSell: false },
    selectedPlanId: 'standard',
  };
}

describe('createJellyfinPushPlugin', () => {
  let eventBus: EventBus;
  let store: ReactiveStore<ComposerState>;
  let playback: PlaybackSpy;

  beforeEach(() => {
    eventBus = createEventBus();
    store = createReactiveStore<ComposerState>({ initialState: createInitialComposerState(), eventBus });
    playback = createPlaybackSpy(eventBus);
  });

  describe('jellyfin:playstate commands', () => {
    it('should pause, unpause, stop, and seek playback from server push ticks', () => {
      const plugin = createJellyfinPushPlugin({ playback, store });
      const teardown = plugin.install({ eventBus, store });

      eventBus.emit('jellyfin:playstate', { Command: 'Pause' });
      eventBus.emit('jellyfin:playstate', { Command: 'Unpause' });
      eventBus.emit('jellyfin:playstate', { Command: 'Stop' });
      eventBus.emit('jellyfin:playstate', { Command: 'Seek', SeekPositionTicks: 125_000_000 });
      eventBus.emit('jellyfin:playstate', { Command: 'Seek', SeekPositionTicks: -50_000_000 });

      assert.deepEqual(playback.calls, [
        { op: 'pause' },
        { op: 'play' },
        { op: 'stop' },
        { op: 'seek', sec: 12.5 },
        { op: 'seek', sec: 0 },
      ]);

      assert.equal(typeof teardown, 'function');
      teardown?.();
    });

    it('should ignore malformed or unrecognized playstate payloads without throwing', () => {
      const plugin = createJellyfinPushPlugin({ playback, store });
      const teardown = plugin.install({ eventBus, store });

      eventBus.emit('jellyfin:playstate', null);
      eventBus.emit('jellyfin:playstate', { Command: 'Seek', SeekPositionTicks: 'not-a-number' });
      eventBus.emit('jellyfin:playstate', { Command: 'UnknownCommand' });

      assert.equal(playback.calls.length, 0);
      assert.equal(typeof teardown, 'function');
      teardown?.();
    });
  });

  describe('jellyfin:command notifications', () => {
    it('should dispatch a server notification from Arguments.Text, falling back to Name and default text', () => {
      const plugin = createJellyfinPushPlugin({ playback, store });
      const teardown = plugin.install({ eventBus, store });

      eventBus.emit('jellyfin:command', { Name: 'DisplayMessage', Arguments: { Text: 'Maintenance at 02:00' } });
      eventBus.emit('jellyfin:command', { Name: 'GoHome' });
      eventBus.emit('jellyfin:command', null);

      const state = store.getState();
      const messages = state.notifications.map((n) => n['message']);
      assert.ok(messages.includes('Server: Maintenance at 02:00'));
      assert.ok(messages.includes('Server: GoHome'));
      assert.ok(messages.includes('Server: Remote command received'));

      assert.equal(typeof teardown, 'function');
      teardown?.();
    });
  });

  describe('jellyfin:syncplay and jellyfin:library-changed hooks', () => {
    it('should invoke onSyncPlayPush and onLibraryChanged callbacks and notify on library refresh', () => {
      let syncCalls = 0;
      let libCalls = 0;
      const plugin = createJellyfinPushPlugin({
        playback,
        store,
        onSyncPlayPush: () => { syncCalls += 1; },
        onLibraryChanged: () => { libCalls += 1; },
      });
      const teardown = plugin.install({ eventBus, store });

      eventBus.emit('jellyfin:syncplay', { GroupId: 'grp-1' });
      eventBus.emit('jellyfin:library-changed', { ItemsAdded: ['item-9'] });

      assert.equal(syncCalls, 1);
      assert.equal(libCalls, 1);
      const state = store.getState();
      assert.ok(
        state.notifications.some((n) => n['message'] === 'Library updated on media server.'),
      );

      assert.equal(typeof teardown, 'function');
      teardown?.();
    });
  });

  describe('lifecycle and teardown', () => {
    it('should be a safe no-op when installed without an eventBus', () => {
      const plugin = createJellyfinPushPlugin({ playback, store });
      assert.equal(Reflect.apply(plugin.install, plugin, [{}]), undefined);
    });

    it('should stop reacting to all push channels once teardown runs', () => {
      let libCalls = 0;
      let syncCalls = 0;
      const plugin = createJellyfinPushPlugin({
        playback,
        store,
        onLibraryChanged: () => { libCalls += 1; },
        onSyncPlayPush: () => { syncCalls += 1; },
      });
      const teardown = plugin.install({ eventBus, store });
      assert.equal(typeof teardown, 'function');
      teardown?.();

      eventBus.emit('jellyfin:playstate', { Command: 'Pause' });
      eventBus.emit('jellyfin:command', { Arguments: { Text: 'Ignored' } });
      eventBus.emit('jellyfin:syncplay', {});
      eventBus.emit('jellyfin:library-changed', {});

      const state = store.getState();
      assert.equal(playback.calls.length, 0);
      assert.equal(state.notifications.length, 0);
      assert.equal(libCalls, 0);
      assert.equal(syncCalls, 0);
    });
  });
});

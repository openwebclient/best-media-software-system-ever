import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  createDefaultClientState,
  createEventBus,
  createReactiveStore,
} from 'shared-browser-client-components';
import { createJellyfinPushPlugin } from '../createJellyfinPushPlugin.ts';

function createPlaybackSpy() {
  const calls = [];
  return {
    calls,
    pause() { calls.push({ op: 'pause' }); },
    play() { calls.push({ op: 'play' }); },
    stop() { calls.push({ op: 'stop' }); },
    seek(sec) { calls.push({ op: 'seek', sec }); },
  };
}

describe('createJellyfinPushPlugin', () => {
  let eventBus;
  let store;
  let playback;

  beforeEach(() => {
    eventBus = createEventBus();
    store = createReactiveStore({ initialState: createDefaultClientState(), eventBus });
    playback = createPlaybackSpy();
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

      teardown();
    });

    it('should ignore malformed or unrecognized playstate payloads without throwing', () => {
      const plugin = createJellyfinPushPlugin({ playback, store });
      const teardown = plugin.install({ eventBus, store });

      eventBus.emit('jellyfin:playstate', null);
      eventBus.emit('jellyfin:playstate', { Command: 'Seek', SeekPositionTicks: 'not-a-number' });
      eventBus.emit('jellyfin:playstate', { Command: 'UnknownCommand' });

      assert.equal(playback.calls.length, 0);
      teardown();
    });
  });

  describe('jellyfin:command notifications', () => {
    it('should dispatch a server notification from Arguments.Text, falling back to Name and default text', () => {
      const plugin = createJellyfinPushPlugin({ playback, store });
      const teardown = plugin.install({ eventBus, store });

      eventBus.emit('jellyfin:command', { Name: 'DisplayMessage', Arguments: { Text: 'Maintenance at 02:00' } });
      eventBus.emit('jellyfin:command', { Name: 'GoHome' });
      eventBus.emit('jellyfin:command', null);

      const messages = store.getState().notifications.map((n) => n.message);
      assert.ok(messages.includes('Server: Maintenance at 02:00'));
      assert.ok(messages.includes('Server: GoHome'));
      assert.ok(messages.includes('Server: Remote command received'));

      teardown();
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
      assert.ok(
        store.getState().notifications.some((n) => n.message === 'Library updated on media server.'),
      );

      teardown();
    });
  });

  describe('lifecycle and teardown', () => {
    it('should be a safe no-op when installed without an eventBus', () => {
      const plugin = createJellyfinPushPlugin({ playback, store });
      assert.equal(plugin.install({}), undefined);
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
      teardown();

      eventBus.emit('jellyfin:playstate', { Command: 'Pause' });
      eventBus.emit('jellyfin:command', { Arguments: { Text: 'Ignored' } });
      eventBus.emit('jellyfin:syncplay', {});
      eventBus.emit('jellyfin:library-changed', {});

      assert.equal(playback.calls.length, 0);
      assert.equal(store.getState().notifications.length, 0);
      assert.equal(libCalls, 0);
      assert.equal(syncCalls, 0);
    });
  });
});

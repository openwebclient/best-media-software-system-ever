import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-contract';
import { selectCatalogFromStore, selectStoreState } from '#selectors';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture, requireHeroId } from '#test-fixtures';
import type { ComposerApp } from '#types';
import { bindJellyfinEvents } from '../bindJellyfinEvents.ts';
import { createEventBinder } from '../eventBinder.ts';

function createMockRoot() {
  const listeners = new Map<string, Set<EventListenerOrEventListenerObject>>();
  return {
    listeners,
    addEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (!fn) return;
      const set = listeners.get(type) ?? new Set<EventListenerOrEventListenerObject>();
      set.add(fn);
      listeners.set(type, set);
    },
    removeEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (fn) listeners.get(type)?.delete(fn);
    },
    dispatchEvent: () => true,
    async dispatch(type: string, detail: Record<string, unknown> = {}) {
      const ev = new CustomEvent(type, { detail });
      for (const fn of listeners.get(type) ?? []) {
        if (typeof fn === 'function') await fn(ev);
        else await fn.handleEvent(ev);
      }
    },
  };
}

describe('bindJellyfinEvents', () => {
  it('should route music, reader, photos, admin-console, wizard, server, and metadata events and unbind cleanly', async () => {
    const tracked: string[] = [];
    let taskRan = false;
    let keyCreated = false;
    let keyRevoked = false;
    let metaSaved = false;
    let metaIdentified = false;
    let collCreated = false;

    const baseApp = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      telemetrySinks: [(ev) => tracked.push(ev.eventName)],
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await baseApp.boot();

    const app: ComposerApp = {
      ...baseApp,
      backend: {
        ...baseApp.backend,
        adminExtended: {
          listUsers: async () => [],
          listScheduledTasks: async () => [],
          runScheduledTask: async (taskId) => { taskRan = true; return { started: true, taskId }; },
          stopScheduledTask: async (taskId) => ({ stopped: true, taskId }),
          listApiKeys: async () => [],
          createApiKey: async (appName) => { keyCreated = true; return { created: true, appName }; },
          revokeApiKey: async (key) => { keyRevoked = true; return { revoked: true, key }; },
          listServerLogs: async () => [],
        },
        metadata: {
          updateItem: async (itemId) => { metaSaved = true; return { updated: true, itemId }; },
          identifyItem: async () => { metaIdentified = true; return []; },
          createCollection: async (name) => { collCreated = true; return { name }; },
        },
      },
      serverRegistry: {
        ...baseApp.serverRegistry,
        pingServer: async (url) => ({ ok: true, url, serverName: 'Home NAS', version: '10.10.2' }),
      },
    };

    const root = createMockRoot();
    let renders = 0;
    const binder = createEventBinder(root, () => { renders += 1; });
    bindJellyfinEvents(app, root, binder.on, () => { renders += 1; });
    const heroId = requireHeroId(selectCatalogFromStore(app.store).hero);

    await root.dispatch('sbc-music-action', { action: 'instant-mix', trackId: 't1' });
    assert.ok(selectStoreState(app.store).notifications.some((n) => String(n['message']).includes('Instant Mix')));

    await root.dispatch('sbc-reader-progress', { page: 2, pct: 50 });
    await root.dispatch('sbc-reader-close', {});
    assert.equal(app.router.getCurrent().path, '/libraries');

    await root.dispatch('sbc-photo-action', { action: 'slideshow', active: true });
    await root.dispatch('sbc-admin-console-action', { action: 'refresh-library' });
    await root.dispatch('sbc-admin-console-action', { action: 'run-task', id: 'scan' });
    await root.dispatch('sbc-admin-console-action', { action: 'create-api-key', value: 'ci-bot' });
    await root.dispatch('sbc-admin-console-action', { action: 'revoke-api-key', id: 'key-1' });
    await root.dispatch('sbc-admin-console-action', { action: 'custom-noop' });

    await root.dispatch('sbc-wizard-complete', { locale: 'en-US' });
    await root.dispatch('sbc-server-action', { action: 'connect', serverId: 'srv-1' });
    await root.dispatch('sbc-server-action', { action: 'add', serverId: 'nas-1', url: 'http://nas.local:8096' });
    await root.dispatch('sbc-server-action', { action: 'remove', serverId: 'nas-1' });
    await root.dispatch('sbc-metadata-action', { action: 'save', id: heroId, title: 'Updated' });
    await root.dispatch('sbc-metadata-action', { action: 'identify', id: heroId, title: 'Match' });
    await root.dispatch('sbc-metadata-action', { action: 'create-collection', id: heroId, collectionName: 'Sci-Fi' });

    assert.equal(taskRan, true);
    assert.equal(keyCreated, true);
    assert.equal(keyRevoked, true);
    assert.equal(metaSaved, true);
    assert.equal(metaIdentified, true);
    assert.equal(collCreated, true);
    assert.ok(renders >= 10);

    for (const ev of ['music:action', 'reader:progress', 'photos:action', 'admin:console_action', 'wizard:complete', 'servers:action', 'metadata:action']) {
      assert.ok(tracked.includes(ev), `missing event: ${ev}`);
    }

    binder.unbind();
    for (const set of root.listeners.values()) assert.equal(set.size, 0);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as sbc from '@openwebclient/backend-jellyfin';

import { createComposerApp } from '../../src/app/createComposerApp.ts';
import { createHydratedJellyfinBackend } from '../../src/app/bootstrap/hydrateJellyfinAdapter.ts';
import { APP_ROUTE_METADATA } from '../../src/app/composerRoutes.ts';
import { createJellyfinConnectionStore, probeJellyfinServer } from '../../src/shared/state/jellyfinConnectionStore.ts';
import { selectCatalogFromStore } from '../../src/shared/state/selectors/index.ts';
import { startMockJellyfinServer } from '../helpers/mockJellyfinServer.ts';

describe('Jellyfin Connect Wire Integration', () => {
  it('connects via Password and Quick Connect against loopback Jellyfin, hydrates composer app, and resolves live catalog/playback', async () => {
    const server = await startMockJellyfinServer({ serverName: 'Wire Bridge NAS' });
    const memory = new Map<string, string>();
    const storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = {
      getItem: (k) => memory.get(k) ?? null,
      setItem: (k, v) => { memory.set(k, v); },
      removeItem: (k) => { memory.delete(k); },
    };

    try {
      const probe = await probeJellyfinServer(server.baseUrl);
      assert.equal(probe.ok, true);
      assert.equal(probe.serverName, 'Wire Bridge NAS');
      assert.equal(probe.version, '10.10.7');

      const authClient = sbc.createJellyfinBackendAdapter({ serverUrl: server.baseUrl });
      const pwAuth = await authClient.auth.signInWithPassword({ username: 'alex', password: 'demo-password' });
      assert.equal(pwAuth.accessToken, 'tok-wire-pw');

      const store = createJellyfinConnectionStore({ storage, storageKey: 'wire:jf' });
      store.setConnection({
        serverUrl: server.baseUrl,
        serverName: probe.serverName || 'Wire Bridge NAS',
        userId: pwAuth.user?.id ?? null,
        username: pwAuth.user?.name ?? 'alex',
        accessToken: pwAuth.accessToken ?? null,
      });

      const saved = store.getConnection();
      assert.ok(saved);
      const hydrated = createHydratedJellyfinBackend({ connection: saved });
      const app = createComposerApp({
        targetConfig: { targetId: 'desktop-web', displayName: 'Desktop Web' },
        routes: APP_ROUTE_METADATA,
        backend: hydrated,
      });

      const boot = await app.boot();
      try {
        const catalog = selectCatalogFromStore(app.store);
        assert.equal(catalog.hero?.['title'], 'OpenClient Horizon');
        const firstRail = catalog.rails[0];
        const firstItem = Array.isArray(firstRail?.['items']) ? firstRail['items'][0] : null;
        assert.equal(firstItem && typeof firstItem === 'object' ? Reflect.get(firstItem, 'title') : undefined, 'OpenClient Horizon');

        const pb = await hydrated.playback.resolvePlaybackInfo('jf-item-1');
        assert.ok(pb.streamUrl.includes('api_key=tok-wire-pw'));
      } finally {
        boot.stop();
      }

      // Quick Connect wire flow
      const qcInit = await authClient.auth.initiateQuickConnect();
      assert.equal(qcInit.code, '654321');
      const qcPoll = await authClient.auth.pollQuickConnect(qcInit.secret);
      assert.equal(qcPoll.authenticated, true);
      assert.equal(qcPoll.accessToken, 'tok-wire-qc');
    } finally {
      await server.close();
    }
  });

  it('supports optional live JELLYFIN_TEST_URL /System/Info/Public acceptance probe when configured', async () => {
    const liveUrl = process.env['JELLYFIN_TEST_URL'];
    if (!liveUrl) return;

    const result = await probeJellyfinServer(liveUrl);
    assert.equal(result.ok, true, `Live Jellyfin probe failed: ${result.message}`);
    assert.ok(result.latencyMs > 0);
  });
});

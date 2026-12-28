import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createHydratedJellyfinBackend } from '../hydrateJellyfinAdapter.ts';

describe('createHydratedJellyfinBackend', () => {
  it('hydrates auth session, injects Token + userId into fetch requests, resolves profiles/playback, and clears on signOut', async () => {
    const seenUrls: string[] = [];
    const seenAuthHeaders: string[] = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      seenUrls.push(url);
      const hdr = init?.headers;
      if (hdr && !Array.isArray(hdr) && !(hdr instanceof Headers)) {
        for (const [k, v] of Object.entries(hdr)) {
          if (k.toLowerCase() === 'authorization' && typeof v === 'string') seenAuthHeaders.push(v);
        }
      }

      if (url.includes('/Users/u-42/Views')) {
        return Response.json({ Items: [{ Id: 'lib-1', Name: 'Movies', CollectionType: 'movies' }] });
      }
      if (url.includes('/Users')) return Response.json([]);
      if (url.includes('/Items/item-9/PlaybackInfo')) {
        return Response.json({
          MediaSources: [{
            Id: 'src-1',
            Container: 'mp4',
            DirectStreamUrl: '/Videos/item-9/stream?Static=true',
          }],
        });
      }
      return Response.json({ Items: [] });
    };

    const adapter = createHydratedJellyfinBackend({
      connection: {
        serverUrl: 'https://jf.example.invalid',
        serverName: 'Studio Bridge',
        userId: 'u-42',
        username: 'brad',
        accessToken: 'tok-live-789',
      },
      fetchImpl: mockFetch,
    });

    assert.equal(adapter.label, 'Studio Bridge');
    assert.deepEqual(adapter.auth.getSession(), {
      authenticated: true,
      accessToken: 'tok-live-789',
      serverUrl: 'https://jf.example.invalid',
      userId: 'u-42',
      user: { id: 'u-42', name: 'brad' },
    });

    const sections = await adapter.catalog.getLibraries();
    assert.equal(sections[0]?.id, 'lib-1');
    assert.ok(seenUrls.some((u) => u.includes('/Users/u-42/Views')));
    assert.ok(seenAuthHeaders.some((h) => h.includes('Token="tok-live-789"')));

    const profiles = await adapter.profiles.list();
    assert.deepEqual(profiles, [{ id: 'u-42', name: 'brad', maturity: 'Server Policy' }]);

    const playback = await adapter.playback.resolvePlaybackInfo('item-9');
    assert.ok(playback.streamUrl.includes('api_key=tok-live-789'));

    const socket = adapter.connectSocket?.({ webSocketFactory: () => ({ readyState: 1, addEventListener() {}, send() {}, close() {} }) });
    assert.ok(socket);
    assert.ok(socket.url.includes('api_key=tok-live-789'));
    assert.equal(typeof socket.disconnect, 'function');
    socket.disconnect();

    await adapter.auth.signOut();
    assert.equal(adapter.auth.getSession().authenticated, false);
  });
});

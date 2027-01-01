import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { createComposerApp } from '#app/createComposerApp';
import { APP_ROUTE_METADATA } from '../../composerRoutes.ts';
import { jellyfinConnectionStore } from '../../../shared/state/jellyfinConnectionStore.ts';
import { buildAccountMenuContract } from '../accountMenuProjection.ts';

describe('buildAccountMenuContract', () => {
  afterEach(() => {
    jellyfinConnectionStore.disconnect();
  });

  it('projects anonymous guest contract when offline and unauthenticated', () => {
    jellyfinConnectionStore.disconnect();
    const app = createComposerApp({
      targetConfig: { targetId: 'desktop-web', displayName: 'Desktop Web' },
      routes: APP_ROUTE_METADATA,
    });
    const contract = buildAccountMenuContract(app.store.getState());

    assert.equal(contract.sessionKind, 'anonymous');
    assert.equal(contract.identity.displayName, 'Guest');
    assert.equal(contract.identity.subtitle, 'Offline · Demo Library');
    assert.equal(contract.primaryAction.kind, 'sign-in');
    assert.ok(contract.links.some((l) => l.path === '/profiles'));
    assert.ok(contract.links.some((l) => l.path === '/plans'));
  });

  it('projects authenticated contract with server name when Jellyfin is connected', () => {
    jellyfinConnectionStore.setConnection({
      serverUrl: 'http://127.0.0.1:8096',
      serverName: 'Home NAS',
      userId: 'u-1',
      username: 'alex',
      accessToken: 'tok-123',
    });
    const app = createComposerApp({
      targetConfig: { targetId: 'desktop-web', displayName: 'Desktop Web' },
      routes: APP_ROUTE_METADATA,
    });
    const contract = buildAccountMenuContract(app.store.getState());

    assert.equal(contract.sessionKind, 'authenticated');
    assert.equal(contract.identity.displayName, 'alex');
    assert.equal(contract.identity.subtitle, 'Home NAS');
    assert.equal(contract.primaryAction.kind, 'manage-connection');
    assert.equal(contract.links.some((l) => l.path === '/plans'), false);
  });
});

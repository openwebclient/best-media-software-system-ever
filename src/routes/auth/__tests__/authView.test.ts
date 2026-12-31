import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ComposerApp } from '#types';
import { AUTH_VIEW_MODE, isAuthViewMode, renderAuthView } from '../authView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('authView', () => {
  it('freezes AUTH_VIEW_MODE and validates AuthViewMode values', () => {
    assert.equal(Object.isFrozen(AUTH_VIEW_MODE), true);
    assert.equal(isAuthViewMode('device-code'), true);
    assert.equal(isAuthViewMode('quick-connect'), true);
    assert.equal(isAuthViewMode('unknown-mode'), false);
  });

  it('renders <sbc-auth-gate> with quick-connect for Jellyfin and email fallback for OTT', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderAuthView({ app, view: 'auth', route: { path: '/auth', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
      assert.equal(created[0]?.getAttribute('mode'), 'quick-connect');

      created.length = 0;
      const ottApp: ComposerApp = { ...app, backend: { ...app.backend, flavor: 'ott', capabilities: { ...app.backend.capabilities, quickConnect: false } } };
      renderAuthView({ app: ottApp, view: 'auth', route: { path: '/auth', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
      assert.equal(created[0]?.getAttribute('mode'), 'email');
    });
  });
});

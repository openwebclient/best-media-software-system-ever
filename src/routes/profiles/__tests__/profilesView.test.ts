import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderProfilesView } from '../profilesView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('profilesView', () => {
  it('renders /profiles header and <sbc-profile-manager>', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderProfilesView({ app, view: 'profiles', route: { path: '/profiles', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-PROFILE-MANAGER');
    assert.ok(el && Array.isArray(el['profiles']));
  });
});

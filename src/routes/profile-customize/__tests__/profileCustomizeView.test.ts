import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderProfileCustomizeView } from '../profileCustomizeView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('profileCustomizeView', () => {
  it('renders <sbc-profile-customization> with active profile config', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderProfileCustomizeView({ app, view: 'profile-customize', route: { path: '/profile-customize', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-PROFILE-CUSTOMIZATION');
    assert.ok(el && isRecord(el['config']) && el['config']['mode'] === 'customize');
  });
});

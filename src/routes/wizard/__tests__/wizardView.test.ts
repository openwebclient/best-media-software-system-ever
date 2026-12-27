import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderWizardView } from '../wizardView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('wizardView', () => {
  it('renders <sbc-setup-wizard> for initial setup', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderWizardView({ app, view: 'wizard', route: { path: '/wizard', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    assert.ok(created.some((e) => e.tagName === 'SBC-SETUP-WIZARD'));
  });
});

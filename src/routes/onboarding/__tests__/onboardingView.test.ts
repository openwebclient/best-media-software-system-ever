import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderOnboardingView } from '../onboardingView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('onboardingView', () => {
  it('renders <sbc-onboarding-splash> with mode="onboarding"', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderOnboardingView({ app, view: 'onboarding', route: { path: '/onboarding', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    assert.equal(created[0]?.tagName, 'SBC-ONBOARDING-SPLASH');
    assert.equal(created[0]?.getAttribute('mode'), 'onboarding');
  });
});

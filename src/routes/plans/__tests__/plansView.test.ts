import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderPlansView } from '../plansView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('plansView', () => {
  it('renders <sbc-paywall-plans> bound to active billingProvider', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness('ott');
    await runWithDocument(() => {
      renderPlansView({ app, view: 'plans', route: { path: '/plans', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-PAYWALL-PLANS');
    assert.equal(el?.['billingProvider'], app.billing.provider);
  });
});

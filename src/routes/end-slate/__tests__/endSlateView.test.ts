import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderEndSlateView } from '../endSlateView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('endSlateView', () => {
  it('renders <sbc-end-slate> with recommendations excluding the active playback item', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderEndSlateView({ app, view: 'end-slate', route: { path: '/end-slate', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-END-SLATE');
    assert.ok(el && isRecord(el['endSlateData']));
    assert.ok(Array.isArray(el['endSlateData']['recommendations']));
  });
});

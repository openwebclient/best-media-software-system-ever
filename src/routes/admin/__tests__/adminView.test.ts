import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderAdminView } from '../adminView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('adminView', () => {
  it('renders <sbc-server-admin-console> with serverInfo and scheduled tasks', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderAdminView({ app, view: 'admin', route: { path: '/admin', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-SERVER-ADMIN-CONSOLE');
    assert.ok(el && isRecord(el['adminState']) && Array.isArray(el['adminState']['scheduledTasks']));
  });
});

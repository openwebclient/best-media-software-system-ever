import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderMigrationView } from '../migrationView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('migrationView', () => {
  it('renders <sbc-account-migration> in migrate mode', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderMigrationView({ app, view: 'migration', route: { path: '/migration', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    assert.ok(created.some((e) => e.tagName === 'SBC-ACCOUNT-MIGRATION' && e['mode'] === 'migrate'));
  });
});

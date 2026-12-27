import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderSettingsView } from '../settingsView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('settingsView', () => {
  it('renders <sbc-settings-router> and <sbc-subtitle-previewer>', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderSettingsView({ app, view: 'settings', route: { path: '/settings', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const routerEl = created.find((e) => e.tagName === 'SBC-SETTINGS-ROUTER');
    assert.ok(routerEl && isRecord(routerEl['deviceInfo']) && routerEl['deviceInfo']['backendId'] === app.backend.id);
    assert.ok(created.some((e) => e.tagName === 'SBC-SUBTITLE-PREVIEWER'));
  });
});

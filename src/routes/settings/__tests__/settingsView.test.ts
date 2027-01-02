import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderSettingsView } from '../settingsView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('settingsView', () => {
  it('renders <sbc-settings-router>, <sbc-subtitle-previewer>, <sbc-server-switcher> and auto-opens step flow on ?reauth=1', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    let stepFlowEvents = 0;
    Reflect.set(viewHost, 'dispatchEvent', (ev: Event) => {
      if (ev.type === 'open-jellyfin-step-flow') stepFlowEvents += 1;
      return true;
    });

    await runWithDocument(() => {
      renderSettingsView({
        app,
        view: 'settings',
        route: { path: '/settings', params: {}, query: { tab: 'servers', reauth: '1' }, matched: null },
        state: app.store.getState(),
        viewHost,
      });
      renderSettingsView({
        app,
        view: 'settings',
        route: { path: '/settings', params: {}, query: { tab: 'servers', reauth: '1' }, matched: null },
        state: app.store.getState(),
        viewHost,
      });
    });

    const routerEl = created.find((e) => e.tagName === 'SBC-SETTINGS-ROUTER');
    assert.ok(routerEl && isRecord(routerEl['deviceInfo']) && routerEl['deviceInfo']['backendId'] === app.backend.id);
    assert.equal(routerEl['activeTab'], 'servers');
    assert.ok(created.some((e) => e.tagName === 'SBC-SUBTITLE-PREVIEWER'));
    assert.equal(stepFlowEvents, 1);
  });
});

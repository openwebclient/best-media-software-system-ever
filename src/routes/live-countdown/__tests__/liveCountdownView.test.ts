import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderLiveCountdownView } from '../liveCountdownView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('liveCountdownView', () => {
  it('renders <sbc-live-countdown> and falls back to live-default when no program matches', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    const emptyState = { ...app.store.getState(), liveTv: { channels: [], programs: [], timers: [] } };
    await runWithDocument(() => {
      renderLiveCountdownView({ app, view: 'live-countdown', route: { path: '/live-countdown/unknown', params: { id: 'unknown' }, query: {}, matched: null }, state: emptyState, viewHost });
    });
    const info = created.find((e) => e.tagName === 'SBC-LIVE-COUNTDOWN')?.['eventInfo'];
    assert.equal(isRecord(info) ? info['id'] : undefined, 'live-default');
  });
});

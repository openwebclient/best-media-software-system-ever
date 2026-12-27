import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderCalendarView } from '../calendarView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('calendarView', () => {
  it('renders <sbc-catalog-filter-bar> and <sbc-release-calendar> entries', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderCalendarView({ app, view: 'calendar', route: { path: '/calendar', params: {}, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    assert.ok(created.some((e) => e.tagName === 'SBC-CATALOG-FILTER-BAR'));
    const cal = created.find((e) => e.tagName === 'SBC-RELEASE-CALENDAR');
    assert.ok(cal && Array.isArray(cal['entries']) && cal['entries'].length >= 2);
  });
});

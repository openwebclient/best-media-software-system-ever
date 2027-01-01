import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CALENDAR_LABEL_KEY, DEFAULT_CALENDAR_LABELS, isCalendarLabelKey, resolveCalendarLabel } from '../calendarCopy.ts';

describe('src/routes/calendar/calendarCopy', () => {
  it('validates calendar label keys and provides non-empty defaults', () => {
    for (const key of Object.values(CALENDAR_LABEL_KEY)) {
      assert.equal(isCalendarLabelKey(key), true);
      assert.ok(DEFAULT_CALENDAR_LABELS[key].length > 0);
    }
    assert.equal(isCalendarLabelKey('calendar.invalid'), false);
    assert.equal(isCalendarLabelKey(123), false);
  });

  it('supports translator overrides with English fallback', () => {
    assert.equal(resolveCalendarLabel(CALENDAR_LABEL_KEY.ENTRY_1_TITLE), 'Star Drifters');
    assert.equal(resolveCalendarLabel(CALENDAR_LABEL_KEY.ENTRY_2_TITLE, () => 'Expreso Orbital'), 'Expreso Orbital');
  });
});

import { mountEl, type ViewRendererContext } from '../../components/index.ts';
import { CALENDAR_LABEL_KEY, resolveCalendarLabel } from './calendarCopy.ts';

/** Renders the `/calendar` release schedule and filter bar view. */
export const renderCalendarView = ({ viewHost }: ViewRendererContext): void => {
  mountEl(viewHost, 'sbc-catalog-filter-bar');
  const day = resolveCalendarLabel(CALENDAR_LABEL_KEY.DAY_MON);
  mountEl(viewHost, 'sbc-release-calendar', {
    entries: [
      { id: 'sim-1', day, timeLabel: '14:00', title: resolveCalendarLabel(CALENDAR_LABEL_KEY.ENTRY_1_TITLE), episodeLabel: 'EP 12', isDub: false },
      { id: 'sim-2', day, timeLabel: '16:30', title: resolveCalendarLabel(CALENDAR_LABEL_KEY.ENTRY_2_TITLE), episodeLabel: 'EP 8', isDub: true },
    ],
  });
};

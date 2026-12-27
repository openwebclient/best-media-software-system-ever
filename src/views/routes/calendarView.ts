import { mountEl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/calendar` release schedule and filter bar view. */
export function renderCalendarView({ viewHost }: ViewRendererContext): void {
  mountEl(viewHost, 'sbc-catalog-filter-bar');
  mountEl(viewHost, 'sbc-release-calendar', {
    entries: [
      { id: 'sim-1', day: 'Mon', timeLabel: '14:00', title: 'Star Drifters', episodeLabel: 'EP 12', isDub: false },
      { id: 'sim-2', day: 'Mon', timeLabel: '16:30', title: 'Orbital Express', episodeLabel: 'EP 8', isDub: true },
    ],
  });
}

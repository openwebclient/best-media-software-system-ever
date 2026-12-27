import { selectLiveTvState } from '#selectors';
import { readOptString } from '#utils';
import { mountEl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/live-countdown/:id` upcoming live broadcast countdown view. */
export function renderLiveCountdownView({ route, state, viewHost }: ViewRendererContext): void {
  const ps = selectLiveTvState(state).programs, p = ps.find((x) => x.id === route.params['id']) ?? ps[0], end = readOptString(p, 'endIso');
  mountEl(viewHost, 'sbc-live-countdown', {
    eventInfo: {
      id: p?.id ?? 'live-default', title: p?.title ?? 'Live Broadcast',
      startsAtIso: readOptString(p, 'startIso') ?? new Date().toISOString(),
      ...(end ? { endsAtIso: end } : {}),
    },
  });
}

import { selectCatalogState, selectPlaybackState } from '#selectors';
import { mountEl, toEndSlateItem, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/end-slate` post-playback up-next and recommendations view. */
export function renderEndSlateView({ app, state, viewHost }: ViewRendererContext): void {
  const pb = selectPlaybackState(app.playback), rawRecs = selectCatalogState(state).rails?.[0]?.['items'];
  const recs = Array.isArray(rawRecs)
    ? rawRecs.flatMap((x) => { const it = toEndSlateItem(x); return it && it.id !== pb.item?.id ? [it] : []; })
    : [];
  mountEl(viewHost, 'sbc-end-slate', {
    endSlateData: { completedItem: toEndSlateItem(pb.item), upNextItem: toEndSlateItem(pb.upNextItem), countdownSec: pb.upNextCountdownSec, recommendations: recs },
  });
}

import { renderPlayerView as mountPlayerView } from '../../features/playback/index.ts';
import type { ViewRendererContext } from '../../components/index.ts';

/** Renders the `/player/:id` adaptive `<sbc-video-player>` view. */
export function renderPlayerView({ app, state, viewHost, playerContext }: ViewRendererContext): boolean {
  return mountPlayerView(app, state, viewHost, playerContext ?? { el: null, loadedStreamUrl: null });
}

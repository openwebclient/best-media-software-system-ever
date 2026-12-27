import { DEFAULT_EPG, DEFAULT_LIVE_CHANNELS } from 'shared-browser-client-components';
import { selectLiveTvState } from '#selectors';
import { readOptString } from '#utils';
import { mountEl, renderPanelHeader, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/live-tv` IPTV channels and EPG guide view. */
export function renderLiveTvView({ app, state, viewHost }: ViewRendererContext): void {
  renderPanelHeader(viewHost, 'Live TV &amp; IPTV', '24/7 HLS channels or .m3u import.');
  const l = selectLiveTvState(state);
  mountEl(viewHost, 'sbc-live-tv-guide', {
    channels: l.channels.length > 0 ? l.channels : DEFAULT_LIVE_CHANNELS.map((c) => ({ id: String(c.id ?? ''), title: String(c.title ?? 'Live IPTV'), streamUrl: readOptString(c, 'streamUrl') ?? '', group: c.genres?.join(' · ') || 'Live IPTV' })),
    programs: l.programs.length > 0 ? l.programs : [...DEFAULT_EPG],
    timers: l.timers,
    supportsDvr: app.backend.capabilities.dvrTimers,
  });
}

import { selectCastState } from '#selectors';
import { pickStrings, readOptString } from '#utils';
import { mountEl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/cast` remote casting target picker view. */
export function renderCastView({ app, viewHost }: ViewRendererContext): void {
  const st = selectCastState(app.cast);
  mountEl(viewHost, 'sbc-cast-picker', {
    castState: {
      supported: st.supported, selectedSessionId: st.selectedSessionId,
      sessions: st.sessions.map((s) => ({ id: String(s['id'] ?? ''), ...pickStrings(s, ['deviceName']), nowPlaying: readOptString(s, 'nowPlaying') ?? null })),
    },
  });
}

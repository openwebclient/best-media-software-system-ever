import { mountEl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/music` album, tracklist, lyrics, and chapters hub view. */
export function renderMusicView({ viewHost }: ViewRendererContext): void {
  mountEl(viewHost, 'sbc-music-hub', {
    musicState: {
      albumTitle: 'Original Soundtrack', artistName: 'OpenClient Orchestra',
      tracks: [{ id: 'track-1', title: 'Main Overture', durationLabel: '3:42' }, { id: 'track-2', title: 'Night Skyline', durationLabel: '4:15' }],
      lyrics: [{ timeSec: 0, text: '[Instrumental Intro]' }, { timeSec: 12, text: 'Across the horizon of stars' }],
      chapters: [{ id: 'ch-1', title: 'Chapter 1: Departure', startSec: 0 }, { id: 'ch-2', title: 'Chapter 2: Arrival', startSec: 420 }],
    },
  });
}

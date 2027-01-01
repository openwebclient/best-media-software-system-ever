import { mountEl, type ViewRendererContext } from '../../components/index.ts';
import { MUSIC_LABEL_KEY, resolveMusicLabel } from './musicCopy.ts';

/** Renders the `/music` album, tracklist, lyrics, and chapters hub view. */
export const renderMusicView = ({ viewHost }: ViewRendererContext): void => {
  mountEl(viewHost, 'sbc-music-hub', {
    musicState: {
      albumTitle: resolveMusicLabel(MUSIC_LABEL_KEY.ALBUM_TITLE),
      artistName: resolveMusicLabel(MUSIC_LABEL_KEY.ARTIST_NAME),
      tracks: [
        { id: 'track-1', title: resolveMusicLabel(MUSIC_LABEL_KEY.TRACK_1_TITLE), durationLabel: '3:42' },
        { id: 'track-2', title: resolveMusicLabel(MUSIC_LABEL_KEY.TRACK_2_TITLE), durationLabel: '4:15' },
      ],
      lyrics: [
        { timeSec: 0, text: resolveMusicLabel(MUSIC_LABEL_KEY.LYRIC_1_TEXT) },
        { timeSec: 12, text: resolveMusicLabel(MUSIC_LABEL_KEY.LYRIC_2_TEXT) },
      ],
      chapters: [
        { id: 'ch-1', title: resolveMusicLabel(MUSIC_LABEL_KEY.CHAPTER_1_TITLE), startSec: 0 },
        { id: 'ch-2', title: resolveMusicLabel(MUSIC_LABEL_KEY.CHAPTER_2_TITLE), startSec: 420 },
      ],
    },
  });
};

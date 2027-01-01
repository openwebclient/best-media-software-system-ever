/** Function signature for optional i18n translators resolving music view copy keys. */
export type MusicCopyTranslator = (key: MusicLabelKey) => string | undefined;

/** Canonical i18n keys for `/music` album, tracklist, lyrics, and chapter copy. */
export const MUSIC_LABEL_KEY = Object.freeze({
  ALBUM_TITLE: 'music.demo.albumTitle',
  ARTIST_NAME: 'music.demo.artistName',
  TRACK_1_TITLE: 'music.demo.track1Title',
  TRACK_2_TITLE: 'music.demo.track2Title',
  LYRIC_1_TEXT: 'music.demo.lyric1Text',
  LYRIC_2_TEXT: 'music.demo.lyric2Text',
  CHAPTER_1_TITLE: 'music.demo.chapter1Title',
  CHAPTER_2_TITLE: 'music.demo.chapter2Title',
});

/** Union of all valid music UI copy keys. */
export type MusicLabelKey = (typeof MUSIC_LABEL_KEY)[keyof typeof MUSIC_LABEL_KEY];

const MUSIC_LABEL_KEY_SET = new Set<string>(Object.values(MUSIC_LABEL_KEY));

/** Runtime type guard validating whether an unknown value is a `MusicLabelKey`. */
export const isMusicLabelKey = (value: unknown): value is MusicLabelKey =>
  typeof value === 'string' && MUSIC_LABEL_KEY_SET.has(value);

/** Default English copy catalog for `/music` hub demo and fallback content. */
export const DEFAULT_MUSIC_LABELS: Readonly<Record<MusicLabelKey, string>> = Object.freeze({
  [MUSIC_LABEL_KEY.ALBUM_TITLE]: 'Original Soundtrack',
  [MUSIC_LABEL_KEY.ARTIST_NAME]: 'OpenClient Orchestra',
  [MUSIC_LABEL_KEY.TRACK_1_TITLE]: 'Main Overture',
  [MUSIC_LABEL_KEY.TRACK_2_TITLE]: 'Night Skyline',
  [MUSIC_LABEL_KEY.LYRIC_1_TEXT]: '[Instrumental Intro]',
  [MUSIC_LABEL_KEY.LYRIC_2_TEXT]: 'Across the horizon of stars',
  [MUSIC_LABEL_KEY.CHAPTER_1_TITLE]: 'Chapter 1: Departure',
  [MUSIC_LABEL_KEY.CHAPTER_2_TITLE]: 'Chapter 2: Arrival',
});

/** Resolves a music copy key via an optional translator, falling back to English defaults. */
export const resolveMusicLabel = (key: MusicLabelKey, t?: MusicCopyTranslator): string =>
  t?.(key) ?? DEFAULT_MUSIC_LABELS[key];

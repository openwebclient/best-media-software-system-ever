import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildComposerDetailsItem, buildLibraryCollectionDetails } from '../detailsPayload.ts';

describe('detailsPayload unit tests', () => {
  it('should build a collection payload with Home / Libraries breadcrumbs for libraries', () => {
    const col = buildLibraryCollectionDetails(
      { id: 'lib-movies', name: 'Movies', kind: 'movies' },
      [{ id: 'm1', title: 'Sintel', durationSec: 900 }],
      (id) => `./artwork/${id}.jpg`,
    );
    assert.equal(col.contentKind, 'collection');
    assert.equal(col.collectionItems?.[0]?.durationLabel, '15m');
    assert.equal(col.breadcrumbs?.[1]?.path, '/libraries');
  });

  it('should enrich series and live items with fallback episodes or live schedule', () => {
    const series = buildComposerDetailsItem({ id: 'series-1', title: 'Cosmic Show', kind: 'SERIES' }, true);
    assert.equal(series.contentKind, 'series');
    assert.ok((series.episodes?.length ?? 0) >= 3);

    const live = buildComposerDetailsItem({ id: 'ch-1', title: 'News 24', kind: 'LIVE', isLive: true }, false);
    assert.equal(live.contentKind, 'live');
    assert.ok((live.liveSchedule?.length ?? 0) >= 2);
  });

  it('should classify movie, series, and live details payloads with library and Live TV breadcrumbs', () => {
    const animeFilm = buildComposerDetailsItem({ id: 'feature-001', title: 'Sintel', kind: 'ANIME', libraryId: 'lib-movies' }, false, './art.jpg');
    assert.equal(animeFilm.contentKind, 'movie');
    assert.equal(animeFilm.inWatchlist, false);
    assert.equal(animeFilm.posterUrl, './art.jpg');
    assert.equal(animeFilm.breadcrumbs?.length, 3);
    assert.equal(animeFilm.breadcrumbs?.[1]?.path, '/library/lib-movies');

    const series = buildComposerDetailsItem({ id: 'series-002', title: 'Fleischer Classics', kind: 'SERIES', libraryId: 'lib-shows' }, true);
    assert.equal(series.contentKind, 'series');
    assert.equal(series.inWatchlist, true);
    assert.equal(series.seasons?.length, 1);
    assert.equal(series.episodes?.length, 3);
    assert.equal(series.breadcrumbs?.[1]?.path, '/library/lib-shows');

    const live = buildComposerDetailsItem({ id: 'live-1', title: 'News 24', kind: 'LIVE' }, false);
    assert.equal(live.contentKind, 'live');
    assert.equal(live.breadcrumbs?.[1]?.path, '/live-tv');
    assert.equal(live.liveSchedule?.length, 2);

    const audio = buildComposerDetailsItem({ id: 'concert-01', title: 'Retrovision — Pour Quoi Royale', kind: 'AUDIO', libraryId: 'lib-music' }, false);
    assert.equal(audio.contentKind, 'audio');
    assert.equal(audio.breadcrumbs?.[1]?.path, '/library/lib-music');
  });
});

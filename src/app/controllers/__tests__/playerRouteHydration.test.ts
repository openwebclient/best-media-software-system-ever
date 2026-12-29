import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeMediaItem } from '@openwebclient/backend-contract';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import type { TelemetryEnvelope } from '@openwebclient/core';
import { selectPlaybackState, selectSelectedItem, selectStoreState } from '#selectors';
import { createMediaApp } from '#app/createMediaApp';
import { assertRecord, createTargetConfigFixture, isRecord } from '#test-fixtures';
import { hydratePlayerRouteItem } from '../playerRouteHydration.ts';

function createAppAt(pathname: string, events?: TelemetryEnvelope[]) {
  return createMediaApp({
    targetConfig: createTargetConfigFixture(),
    backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
    ...(events ? { telemetrySinks: [(ev: TelemetryEnvelope) => events.push(ev)] } : {}),
    runtimeGlobal: { location: { protocol: 'https:', pathname } },
  });
}

describe('playerRouteHydration', () => {
  it('cold-loads /player/ep-201 by resolving the episode, loading stream state, progress, history, and item context', async () => {
    const events: TelemetryEnvelope[] = [];
    let reportedItemId: string | null = null;
    let reportedState: string | undefined;
    const backend = createInMemoryBackendAdapter({ flavor: 'jellyfin' });
    const originalReport = backend.playback.reportProgress;
    backend.playback.reportProgress = async (args: { itemId: string; positionSec: number; state?: string }) => {
      reportedItemId = args.itemId;
      reportedState = args.state;
      return originalReport(args);
    };
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend,
      telemetrySinks: [(ev) => events.push(ev)],
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/player/ep-201' } },
    });

    await app.boot();

    assert.equal(app.router.getCurrent().path, '/player/ep-201');
    assert.equal(app.router.getCurrent().matched?.view, 'player');
    const pb = selectPlaybackState(app.playback);
    assert.equal(pb.item?.id, 'ep-201');
    assert.match(pb.item?.title ?? '', /Mad Scientist/);
    assert.equal(pb.status, 'playing');
    assert.ok(typeof pb.streamUrl === 'string' && pb.streamUrl.length > 0);
    const info = app.getLastPlaybackInfo();
    assert.ok(info && info.itemId === 'ep-201' && info.streamUrl === pb.streamUrl);
    assert.equal(selectStoreState(app.store).activeError, null);
    assert.ok(selectStoreState(app.store).watchHistory.some((entry) => entry.id === 'ep-201'));
    assert.equal(reportedItemId, 'ep-201');
    assert.equal(reportedState, 'playing');
    assert.ok(events.some((e) => e.eventName === 'playback:start'));
    assert.ok(events.some((e) => e.eventName === 'playback:route_hydrate'));
  });

  it('keeps the in-app /details/series-002 -> E01 -> /player/ep-201 flow working and hydrates route-driven navigation', async () => {
    const liveEvents: string[] = [];
    const app = createMediaApp({
      targetConfig: createTargetConfigFixture(),
      backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }),
      telemetrySinks: [(ev) => liveEvents.push(ev.eventName)],
      runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
    });
    await app.boot();

    await app.openItemDetails('series-002');
    assert.equal(app.router.getCurrent().path, '/details/series-002');
    const selected = assertRecord(selectSelectedItem(selectStoreState(app.store)));
    assert.equal(selected['id'], 'series-002');
    const series = await app.backend.catalog.getItemDetails('series-002');
    const ep1 = series?.episodes.find((ep) => ep.id === 'ep-201');
    assert.ok(series && ep1);

    await app.playEpisode(series, ep1);
    assert.equal(app.router.getCurrent().path, '/player/ep-201');
    const pb = selectPlaybackState(app.playback);
    assert.equal(pb.item?.id, 'ep-201');
    assert.equal(pb.status, 'playing');
    assert.ok(typeof pb.streamUrl === 'string' && pb.streamUrl.length > 0);
    assert.equal(app.getLastPlaybackInfo()?.streamUrl, pb.streamUrl);
    assert.equal(selectStoreState(app.store).activeError, null);
    assert.ok(liveEvents.includes('playback:start'));

    app.router.navigate('/player/ep-202');
    await new Promise((resolve) => setTimeout(resolve, 10));
    const next = selectPlaybackState(app.playback);
    assert.equal(next.item?.id, 'ep-202');
    assert.equal(next.status, 'playing');
    assert.ok(typeof next.streamUrl === 'string' && next.streamUrl.length > 0);
  });

  it('shows an explicit unavailable error and leaves playback idle for unknown player IDs', async () => {
    const events: TelemetryEnvelope[] = [];
    const app = createAppAt('/player/missing-episode', events);
    await app.boot();

    const pb = selectPlaybackState(app.playback);
    assert.equal(pb.item, null);
    assert.equal(pb.status, 'idle');
    assert.equal(pb.streamUrl, null);
    const err = assertRecord(selectStoreState(app.store).activeError);
    assert.equal(err['code'], 'ERR_NOT_FOUND');
    assert.match(String(err['message'] ?? ''), /missing-episode/);
    assert.ok(events.some((e) => e.eventName === 'playback:route_unavailable'));
  });

  it('rejects empty IDs, missing streams, maturity blocks, and backend failures explicitly', async () => {
    const app = createAppAt('/');
    await app.boot();

    const empty = await app.hydratePlayerRoute('   ');
    assert.deepEqual(empty, { ok: false, itemId: '', reason: 'empty-id' });
    assert.equal(assertRecord(selectStoreState(app.store).activeError)['code'], 'ERR_NOT_FOUND');

    const originalResolve = app.backend.playback.resolvePlaybackInfo;
    app.backend.playback.resolvePlaybackInfo = async (id, opts) => ({ ...(await originalResolve(id, opts)), streamUrl: '' });
    const noStream = await app.hydratePlayerRoute('ep-201');
    assert.deepEqual(noStream, { ok: false, itemId: 'ep-201', reason: 'stream-unavailable' });
    assert.equal(assertRecord(selectStoreState(app.store).activeError)['code'], 'ERR_STREAM_UNAVAILABLE');
    assert.equal(selectPlaybackState(app.playback).status, 'idle');
    assert.equal(selectPlaybackState(app.playback).item, null);
    assert.equal(app.getLastPlaybackInfo(), null);
    app.backend.playback.resolvePlaybackInfo = originalResolve;

    const kids = await app.upsertProfile({ id: 'kids-1', name: 'Kids', isKids: true });
    if (typeof kids.id === 'string') await app.selectProfile(kids.id);
    const originalGet = app.backend.catalog.getItemDetails;
    app.backend.catalog.getItemDetails = async (id) =>
      id === 'mature-ep'
        ? normalizeMediaItem({ id: 'mature-ep', title: 'Mature Movie', kind: 'MOVIE', rating: 'TV-MA', durationSec: 900 })
        : originalGet(id);
    const blocked = await app.hydratePlayerRoute('mature-ep');
    assert.deepEqual(blocked, { ok: false, itemId: 'mature-ep', reason: 'maturity-blocked' });
    const pinned = assertRecord(selectStoreState(app.store).activeError);
    assert.equal(pinned['code'], 'BEX-MATURED-CONTENT');
    assert.match(String(pinned['message'] ?? ''), /PIN required/);

    app.backend.catalog.getItemDetails = async () => { throw new Error('backend offline'); };
    const failed = await app.hydratePlayerRoute('ep-201');
    assert.deepEqual(failed, { ok: false, itemId: 'ep-201', reason: 'load-failed' });
    const loadErr = assertRecord(selectStoreState(app.store).activeError);
    assert.equal(loadErr['code'], 'ERR_PLAYER_LOAD_FAILED');
    assert.equal(loadErr['retryable'], true);
  });

  it('reuses already-loaded matching playback state without refetching and clears stale errors', async () => {
    const app = createAppAt('/');
    await app.boot();
    await app.playItem('ep-201');

    let detailCalls = 0;
    const originalGet = app.backend.catalog.getItemDetails;
    app.backend.catalog.getItemDetails = async (id) => {
      detailCalls += 1;
      return originalGet(id);
    };
    app.store.dispatch('ERROR/SET', { code: 'ERR_STALE', category: 'media', message: 'Stale error', retryable: false });

    const result = await hydratePlayerRouteItem(
      { store: app.store, playback: app.playback, telemetry: app.telemetry, playItem: app.playItem },
      'ep-201',
    );
    assert.deepEqual(result, { ok: true, itemId: 'ep-201' });
    assert.equal(detailCalls, 0);
    assert.equal(selectStoreState(app.store).activeError, null);
    assert.equal(isRecord(selectPlaybackState(app.playback)) && selectPlaybackState(app.playback).item?.id, 'ep-201');
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hasPlayableSource, isRecord, pickStrings, readOptNumber, readOptString, safeJsonParse, toRecordArray, toStringRecord } from '../typeGuards.ts';

describe('src/utils/typeGuards', () => {
  it('should distinguish plain object records from arrays, primitives, and null', () => {
    assert.equal(isRecord({ a: 1 }), true);
    assert.equal(isRecord(null), false);
    assert.equal(isRecord([1, 2]), false);
    assert.equal(isRecord('text'), false);
  });

  it('should filter record arrays, extract string dictionaries, and safely parse JSON', () => {
    assert.deepEqual(toRecordArray([{ id: '1' }, 'skip', null, { id: '2' }]), [{ id: '1' }, { id: '2' }]);
    assert.deepEqual(toRecordArray('not-array'), []);
    assert.deepEqual(toStringRecord({ a: '1', b: 2, c: '3' }), { a: '1', c: '3' });
    assert.equal(toStringRecord(null), undefined);

    assert.equal(readOptString({ x: 'hi' }, 'x'), 'hi');
    assert.equal(readOptString({ x: 42 }, 'x'), undefined);
    assert.equal(readOptNumber({ n: 5 }, 'n'), 5);
    assert.equal(readOptNumber({ n: Number.NaN }, 'n'), undefined);

    assert.deepEqual(safeJsonParse('{"ok":true}'), { ok: true });
    assert.equal(safeJsonParse('{bad-json'), null);
    assert.deepEqual(pickStrings({ a: 'x', b: ' ', c: 1 }, ['a', 'b', 'c'], true), { a: 'x' });
    assert.deepEqual(pickStrings({ a: 'x', b: '' }, ['a', 'b']), { a: 'x', b: '' });
  });

  it('detects playable source from playback state streamUrl or matching resolved playback info', () => {
    const item = { id: 'ep-201', title: 'Episode' };
    assert.equal(hasPlayableSource({ item: null, streamUrl: 'https://cdn.example/v.m3u8' }, null), false);
    assert.equal(hasPlayableSource({ item, streamUrl: 'https://cdn.example/v.m3u8' }, null), true);
    assert.equal(hasPlayableSource({ item, streamUrl: '   ' }, null), false);
    assert.equal(hasPlayableSource({ item, streamUrl: null }, { itemId: 'ep-201', streamUrl: 'https://cdn.example/info.m3u8' }), true);
    assert.equal(hasPlayableSource({ item, streamUrl: null }, { itemId: 'ep-202', streamUrl: 'https://cdn.example/info.m3u8' }), false);
    assert.equal(hasPlayableSource({ item, streamUrl: null }, { itemId: 'ep-201', streamUrl: ' ' }), false);
  });

});

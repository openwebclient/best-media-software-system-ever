import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseSsrLibraries,
  parseSsrRails,
  parseSsrTargetConfig,
  toSsrMediaItem,
} from '../ssrStateParsers.ts';

test('ssrStateParsers validates target configs, libraries, media items, and rails', () => {
  assert.equal(parseSsrTargetConfig({}), undefined);
  assert.deepEqual(parseSsrTargetConfig({ targetId: 'tv', authMode: 'device' }), {
    targetId: 'tv',
    displayName: 'tv',
    authMode: 'device',
  });
  assert.deepEqual(parseSsrLibraries([{ id: 'm', name: 'Movies' }, { bad: true }]), [
    { id: 'm', name: 'Movies', kind: 'mixed' },
  ]);

  assert.equal(toSsrMediaItem({}), null);
  const item = toSsrMediaItem({ id: 'm-1', genres: ['Sci-Fi', 42] });
  assert.equal(item?.title, 'm-1');
  assert.deepEqual(item?.genres, ['Sci-Fi']);
  assert.equal(parseSsrRails([{ id: 'r1', title: 'Featured', items: [{ id: 'm-1' }, {}] }])?.[0]?.items.length, 1);
});

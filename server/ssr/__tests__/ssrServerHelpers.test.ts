import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { BUILTIN_THEMES, MIME_BY_EXT, resolveSafeDistFile } from '../ssrServerHelpers.ts';

test('ssrServerHelpers provides MIME lookup, theme mapping, and traversal-safe path resolution', () => {
  assert.equal(MIME_BY_EXT['.js'], 'text/javascript; charset=utf-8');
  assert.equal(BUILTIN_THEMES['jellyfin-dark'], 'jellyfin-dark');
  assert.equal(resolveSafeDistFile('/tmp/dist', '../etc/passwd'), null);
  assert.equal(resolveSafeDistFile('/tmp/dist', '/assets/app.js'), path.resolve('/tmp/dist', 'assets/app.js'));
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildLibrarySsrSeoAndBody,
  escapeSsrText,
  injectBrowserImportMap,
  isKnownStaticSsrRoute,
  normalizeSsrPath,
} from '../ssrHtmlHelpers.ts';

describe('ssrHtmlHelpers unit tests', () => {
  it('should escape HTML entities and normalize base-path-prefixed URLs', () => {
    assert.equal(escapeSsrText('<a&"b">'), '&lt;a&amp;&quot;b&quot;&gt;');
    assert.equal(normalizeSsrPath('/previews/pr-9/browse?x=1', '/previews/pr-9'), '/browse');
    assert.equal(isKnownStaticSsrRoute('/browse'), true);
    assert.equal(isKnownStaticSsrRoute('/unknown-xyz'), false);
  });

  it('should build 200/404 library SEO metadata and inject browser importmap', () => {
    const found = buildLibrarySsrSeoAndBody('lib-movies', 'Movies', 'OpenClient', 'https://example.com/library/lib-movies');
    assert.equal(found.status, 200);
    const missing = buildLibrarySsrSeoAndBody('missing', null, 'OpenClient', 'https://example.com/library/missing');
    assert.equal(missing.status, 404);

    const out = injectBrowserImportMap('<html><head></head><body></body></html>');
    assert.match(out, /type="importmap"/);
  });
});

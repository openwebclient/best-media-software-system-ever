import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { syncThemeFavicon } from '../shellChromeHelpers.ts';

const SAMPLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">' +
  '<defs><linearGradient id="sun-grad-midnight-cinema">' +
  '<stop offset="0%" stop-color="#ff3b47" />' +
  '<stop offset="100%" stop-color="#e50914" />' +
  '</linearGradient></defs>' +
  '<g fill="url(#sun-grad-midnight-cinema)"><circle cx="256" cy="256" r="143" /></g></svg>';

describe('themeFavicon', () => {
  it('updates stop colors in the existing radiant sun-crest SVG icon link', () => {
    const fakeLink = { href: `data:image/svg+xml,${encodeURIComponent(SAMPLE_SVG)}` };
    const fakeDoc = {
      querySelector(selector: string) {
        return selector === 'link[rel="icon"]' ? fakeLink : null;
      },
    };

    const result = syncThemeFavicon(
      { primary: '#38bdf8', primaryHover: '#7dd3fc' },
      fakeDoc,
    );

    assert.ok(result?.startsWith('data:image/svg+xml,'));
    const decoded = decodeURIComponent((result ?? '').slice(19));
    assert.match(decoded, /offset="0%" stop-color="#7dd3fc"/);
    assert.match(decoded, /offset="100%" stop-color="#38bdf8"/);
    assert.match(decoded, /url\(#sun-grad-midnight-cinema\)/);
    assert.equal(fakeLink.href, result);
  });

  it('returns null safely when document or icon link is unavailable or non-SVG', () => {
    assert.equal(syncThemeFavicon({ primary: '#e50914', primaryHover: '#ff3b47' }, null), null);
    const icoDoc = { querySelector: () => ({ href: '/favicon.ico' }) };
    assert.equal(syncThemeFavicon({ primary: '#e50914', primaryHover: '#ff3b47' }, icoDoc), null);
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { createMediaApp } from '#src/createMediaApp';
import { createTargetConfigFixture } from '#test-fixtures';
import { mountMediaSurfaceChrome, renderMediaShellHtml } from '../renderMediaShellHtml.ts';

function toHtmlHost(obj: unknown): HTMLElement {
  if (typeof obj !== 'object' || obj === null) throw new TypeError('Expected host');
  return Object.assign(new EventTarget(), obj) as HTMLElement;
}

describe('renderMediaShellHtml unit tests', () => {
  it('should emit semantic shell HTML without inline style attributes', () => {
    const html = renderMediaShellHtml(32);
    assert.match(html, /data-safe-area-inset="32"/);
    assert.equal(/\bstyle=/.test(html), false);
  });

  it('should return null when #bmsse-surface-data is absent or malformed', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();
    const host = toHtmlHost({
      ownerDocument: { getElementById: () => ({ textContent: '{bad-json' }) },
      querySelector: () => null,
    });
    const res = mountMediaSurfaceChrome(host, app, { openInspector: () => {}, expandPersona: () => {} });
    assert.equal(res, null);
  });
});

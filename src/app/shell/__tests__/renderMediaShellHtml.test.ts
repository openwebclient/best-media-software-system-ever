import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { renderAppShellMarkup } from '@openwebclient/ui-chrome/shell';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture } from '#test-fixtures';
import { mountMediaSurfaceChrome } from '../mountShellHelpers.ts';

function toHtmlHost(obj: unknown): HTMLElement {
  if (typeof obj !== 'object' || obj === null) throw new TypeError('Expected host');
  return Object.assign(new EventTarget(), obj) as HTMLElement;
}

describe('renderAppShellMarkup & mountMediaSurfaceChrome unit tests', () => {
  it('should emit semantic shell HTML without inline style attributes', () => {
    const html = renderAppShellMarkup({
      safeAreaInsetPx: 32,
      classPrefix: 'bmsse',
      viewHostId: 'openclient-view-host',
      glossaryHeading: 'Streaming &amp; Smart TV Glossary',
    });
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

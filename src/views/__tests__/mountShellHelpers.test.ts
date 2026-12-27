import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from 'shared-browser-client-components';
import { createMediaApp } from '#src/createMediaApp';
import { createTargetConfigFixture, isRecord } from '#test-fixtures';
import { createComposerOpsSignals, queryComposerShellRefs } from '../mountShellHelpers.ts';

function isHtmlElement(v: unknown): v is HTMLElement {
  return isRecord(v) && typeof v['tagName'] === 'string';
}

describe('mountShellHelpers unit tests', () => {
  it('queries shell refs cleanly with safe rootContainer fallback', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();

    const root = Object.assign(new EventTarget(), {
      tagName: 'DIV',
      ownerDocument: null,
      querySelector: () => null,
    });
    assert.ok(isHtmlElement(root));

    const refs = queryComposerShellRefs(root);
    assert.equal(refs.shellEl, root);
    assert.equal(refs.viewHost, root);
    assert.equal(refs.navEl, null);

    const ops = createComposerOpsSignals('best-media-software-system-ever', app, root);
    assert.equal(typeof ops.getSnapshot, 'function');
    ops.destroy();
  });
});

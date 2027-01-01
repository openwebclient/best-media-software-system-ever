import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createAppOpsSignalsClient } from '@openwebclient/app-kit/shell/ops';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture, isRecord } from '#test-fixtures';
import { queryComposerShellRefs } from '../mountShellHelpers.ts';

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

    const { opsSignals: ops } = createAppOpsSignalsClient({
      app: 'best-media-software-system-ever',
      targetId: app.deviceContext.targetId,
    });
    assert.equal(typeof ops.getSnapshot, 'function');
    ops.destroy();
  });
});

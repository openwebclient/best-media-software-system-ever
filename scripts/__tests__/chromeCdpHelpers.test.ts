import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findPageWsUrl, parseCdpMessage } from '../chromeCdpHelpers.ts';

describe('chromeCdpHelpers', () => {
  it('parses CDP messages and finds page websocket debugger URLs', () => {
    assert.deepEqual(parseCdpMessage('not json'), {});
    const msg = parseCdpMessage(JSON.stringify({ id: 7, method: 'Runtime.consoleAPICalled', result: { result: { value: 'ok' } }, error: { message: 'err' } }));
    assert.equal(msg.id, 7);
    assert.equal(msg.result?.result?.value, 'ok');
    assert.equal(msg.error?.message, 'err');
    assert.equal(findPageWsUrl([{ type: 'worker' }, { type: 'page', webSocketDebuggerUrl: 'ws://127.0.0.1/page/1' }]), 'ws://127.0.0.1/page/1');
    assert.equal(findPageWsUrl(null), undefined);
  });
});

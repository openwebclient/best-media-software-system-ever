import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { recordCdpEvent, type SmokeReport } from '../chromeCdpSmoke.ts';

describe('chromeCdpSmoke event recorder', () => {
  it('should capture console errors, page exceptions, failed assets, and load events', () => {
    const report: SmokeReport = { consoleErrors: [], pageExceptions: [], failedAssets: [], dom: {}, layoutChecks: [] };
    let loaded = 0;

    recordCdpEvent({ method: 'Page.loadEventFired' }, report, () => { loaded += 1; });
    recordCdpEvent({ method: 'Runtime.consoleAPICalled', params: { type: 'error', args: [{ value: 'Boom' }] } }, report, () => {});
    recordCdpEvent({ method: 'Log.entryAdded', params: { entry: { level: 'error', source: 'network', text: '404' } } }, report, () => {});
    recordCdpEvent({ method: 'Runtime.exceptionThrown', params: { exceptionDetails: { text: 'Uncaught' } } }, report, () => {});
    recordCdpEvent({ method: 'Network.responseReceived', params: { response: { status: 500, url: 'https://x/a.js' } } }, report, () => {});
    recordCdpEvent({ method: 'Network.loadingFailed', params: { requestId: 'r1', errorText: 'net::ERR_FAILED' } }, report, () => {});

    assert.equal(loaded, 1);
    assert.deepEqual(report.consoleErrors, ['Boom', '404']);
    assert.deepEqual(report.pageExceptions, ['Uncaught']);
    assert.equal(report.failedAssets.length, 2);
  });
});

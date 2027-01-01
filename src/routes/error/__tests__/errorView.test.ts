import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderErrorView } from '../errorView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('errorView', () => {
  it('renders <sbc-error-screen> with activeError details or ERR_NOT_FOUND fallback', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderErrorView({ app, view: 'error', route: { path: '/missing', params: {}, query: {}, matched: null }, state: { ...app.store.getState(), activeError: null }, viewHost });
      const fallback = created[0]?.['errorInfo'];
      assert.equal(isRecord(fallback) ? fallback['code'] : undefined, 'ERR-ROUTE-404');

      created.length = 0;
      const errState = { ...app.store.getState(), activeError: { code: 'ERR_NET', category: 'network', message: 'Offline', retryable: true } };
      renderErrorView({ app, view: 'error', route: { path: '/error', params: {}, query: {}, matched: null }, state: errState, viewHost });
      const custom = created[0]?.['errorInfo'];
      assert.equal(isRecord(custom) ? custom['code'] : undefined, 'ERR_NET');
      assert.equal(isRecord(custom) ? custom['retryable'] : undefined, true);
    });
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRecord } from '#test-fixtures';
import { renderMetadataView } from '../metadataView.ts';
import { createRouteTestHarness } from '../../../__tests__/routeTestHelper.ts';

describe('metadataView', () => {
  it('renders <sbc-metadata-editor> for the routed item ID', async () => {
    const { app, viewHost, created, runWithDocument } = await createRouteTestHarness();
    await runWithDocument(() => {
      renderMetadataView({ app, view: 'metadata', route: { path: '/metadata/feature-001', params: { id: 'feature-001' }, query: {}, matched: null }, state: app.store.getState(), viewHost });
    });
    const el = created.find((e) => e.tagName === 'SBC-METADATA-EDITOR');
    assert.ok(el && isRecord(el['item']) && el['item']['id'] === 'feature-001');
  });
});

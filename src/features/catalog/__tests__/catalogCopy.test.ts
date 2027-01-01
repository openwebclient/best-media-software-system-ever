import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CATALOG_LABEL_KEY, DEFAULT_CATALOG_LABELS, isCatalogLabelKey, resolveCatalogLabel } from '../catalogCopy.ts';

describe('src/features/catalog/catalogCopy', () => {
  it('validates catalog label keys and provides non-empty defaults', () => {
    for (const key of Object.values(CATALOG_LABEL_KEY)) {
      assert.equal(isCatalogLabelKey(key), true);
      assert.ok(DEFAULT_CATALOG_LABELS[key].length > 0);
    }
    assert.equal(isCatalogLabelKey('catalog.invalid'), false);
    assert.equal(isCatalogLabelKey({}), false);
  });

  it('supports translator overrides with English fallback', () => {
    assert.equal(resolveCatalogLabel(CATALOG_LABEL_KEY.BREADCRUMB_HOME), 'Home');
    assert.equal(resolveCatalogLabel(CATALOG_LABEL_KEY.BREADCRUMB_LIBRARIES, () => 'Bibliotecas'), 'Bibliotecas');
  });
});

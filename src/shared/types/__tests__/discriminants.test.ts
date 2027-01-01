import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DISPLAY_FORM_FACTOR,
  LIBRARY_KIND,
  UI_MODE,
  WELL_KNOWN_LIBRARY_ID,
  isDisplayFormFactor,
  isLibraryKind,
  isLiveTvLibrary,
  isUiMode,
  isWellKnownLibraryId,
} from '../discriminants.ts';

describe('shared L0 discriminants', () => {
  it('freezes enum objects and validates runtime guards for library, uiMode, and formFactor', () => {
    assert.equal(Object.isFrozen(LIBRARY_KIND), true);
    assert.equal(Object.isFrozen(WELL_KNOWN_LIBRARY_ID), true);
    assert.equal(Object.isFrozen(UI_MODE), true);
    assert.equal(Object.isFrozen(DISPLAY_FORM_FACTOR), true);

    for (const kind of Object.values(LIBRARY_KIND)) assert.equal(isLibraryKind(kind), true);
    assert.equal(isLibraryKind('unknown'), false);
    assert.equal(isLibraryKind(null), false);

    for (const id of Object.values(WELL_KNOWN_LIBRARY_ID)) assert.equal(isWellKnownLibraryId(id), true);
    assert.equal(isWellKnownLibraryId('custom-lib'), false);

    assert.equal(isLiveTvLibrary({ id: WELL_KNOWN_LIBRARY_ID.LIVE_TV, kind: LIBRARY_KIND.MIXED }), true);
    assert.equal(isLiveTvLibrary({ id: 'custom', kind: LIBRARY_KIND.LIVE_TV }), true);
    assert.equal(isLiveTvLibrary({ id: WELL_KNOWN_LIBRARY_ID.MOVIES, kind: LIBRARY_KIND.MOVIES }), false);

    for (const mode of Object.values(UI_MODE)) assert.equal(isUiMode(mode), true);
    assert.equal(isUiMode('desktop'), false);

    for (const ff of Object.values(DISPLAY_FORM_FACTOR)) assert.equal(isDisplayFormFactor(ff), true);
    assert.equal(isDisplayFormFactor('watch'), false);
  });
});

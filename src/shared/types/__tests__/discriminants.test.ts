import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BACKEND_FLAVOR,
  CATALOG_FILTER_SCOPE,
  DISPLAY_FORM_FACTOR,
  LIBRARY_KIND,
  NAV_ACTION,
  PLAYBACK_STATUS,
  UI_MODE,
  WELL_KNOWN_LIBRARY_ID,
  isBackendFlavor,
  isCatalogFilterScope,
  isDisplayFormFactor,
  isLibraryKind,
  isLiveTvLibrary,
  isNavAction,
  isPlaybackStatus,
  isUiMode,
  isWellKnownLibraryId,
} from '../discriminants.ts';

describe('shared L0 discriminants', () => {
  it('freezes enum objects and validates runtime guards for library, uiMode, and formFactor', () => {
    assert.equal(Object.isFrozen(LIBRARY_KIND), true);
    assert.equal(Object.isFrozen(WELL_KNOWN_LIBRARY_ID), true);
    assert.equal(Object.isFrozen(UI_MODE), true);
    assert.equal(Object.isFrozen(DISPLAY_FORM_FACTOR), true);
    assert.equal(Object.isFrozen(CATALOG_FILTER_SCOPE), true);
    assert.equal(Object.isFrozen(PLAYBACK_STATUS), true);
    assert.equal(Object.isFrozen(NAV_ACTION), true);
    assert.equal(Object.isFrozen(BACKEND_FLAVOR), true);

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

    for (const scope of Object.values(CATALOG_FILTER_SCOPE)) assert.equal(isCatalogFilterScope(scope), true);
    assert.equal(isCatalogFilterScope('movies'), false);

    for (const status of Object.values(PLAYBACK_STATUS)) assert.equal(isPlaybackStatus(status), true);
    assert.equal(isPlaybackStatus('buffering'), false);

    for (const action of Object.values(NAV_ACTION)) assert.equal(isNavAction(action), true);
    assert.equal(isNavAction('forward'), false);

    for (const flavor of Object.values(BACKEND_FLAVOR)) assert.equal(isBackendFlavor(flavor), true);
    assert.equal(isBackendFlavor('plex'), false);
  });
});

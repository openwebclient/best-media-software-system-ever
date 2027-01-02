import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CAST_ACTION, COMPLIANCE_ACTION, DOWNLOAD_ACTION, PROFILE_CUSTOMIZE_ACTION, PROFILE_MANAGE_ACTION, SYNCPLAY_ACTION,
  isCastAction, isComplianceAction, isDownloadAction, isProfileCustomizeAction, isProfileManageAction, isSyncPlayAction,
} from '../ecosystemActionTypes.ts';

describe('ecosystemActionTypes', () => {
  it('validates all frozen ecosystem action enums and rejects unknown values', () => {
    const cases = [
      [SYNCPLAY_ACTION, isSyncPlayAction],
      [PROFILE_MANAGE_ACTION, isProfileManageAction],
      [COMPLIANCE_ACTION, isComplianceAction],
      [PROFILE_CUSTOMIZE_ACTION, isProfileCustomizeAction],
      [DOWNLOAD_ACTION, isDownloadAction],
      [CAST_ACTION, isCastAction],
    ] as const;

    for (const [enumObj, guard] of cases) {
      assert.equal(Object.isFrozen(enumObj), true);
      for (const value of Object.values(enumObj)) assert.equal(guard(value), true);
      assert.equal(guard('unknown-action'), false);
      assert.equal(guard(null), false);
    }
  });
});

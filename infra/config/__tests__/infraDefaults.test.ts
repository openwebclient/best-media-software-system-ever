import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { INFRA_DEFAULTS } from '../infraDefaults.ts';

describe('infra/config/infraDefaults', () => {
  it('exposes frozen canonical infrastructure defaults', () => {
    assert.equal(Object.isFrozen(INFRA_DEFAULTS), true);
    assert.equal(INFRA_DEFAULTS.JELLYFIN_BASE_PATH, '/jellyfin');
    assert.equal(INFRA_DEFAULTS.HOST_VOLUME_SIZE_GB, 30);
    assert.equal(INFRA_DEFAULTS.EC2_VOLUME_SIZE_GB, 20);
    assert.equal(INFRA_DEFAULTS.PROD_BOOTSTRAP_RETENTION_DAYS, 30);
    assert.equal(INFRA_DEFAULTS.NON_PROD_BOOTSTRAP_RETENTION_DAYS, 7);
  });
});

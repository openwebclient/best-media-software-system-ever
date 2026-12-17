import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CLOUD_MEDIA_HOST_MAP,
  resolveMediaHostPolicy,
  type MediaHostProvider,
} from '../infra/cloudMediaHostSpec.ts';

describe('Cloud-Agnostic Media Origin Host Contract (RFC-002 / RFC-003)', () => {
  it('should enable auto-stop and short bootstrap retention in dev while retaining prod volumes', () => {
    const dev = resolveMediaHostPolicy({ stage: 'dev', provider: 'oracle-cloud' });
    assert.equal(dev.provider, 'oracle-cloud');
    assert.equal(dev.isProduction, false);
    assert.equal(dev.enableAutoStopSchedule, true);
    assert.equal(dev.bootstrapRetentionDays, 7);
    assert.equal(dev.retainStatefulVolumes, false);
    assert.equal(dev.zeroNatGateway, true);

    const prod = resolveMediaHostPolicy({ stage: 'prod', provider: 'gcp' });
    assert.equal(prod.isProduction, true);
    assert.equal(prod.enableAutoStopSchedule, false);
    assert.equal(prod.bootstrapRetentionDays, 30);
    assert.equal(prod.retainStatefulVolumes, true);
  });

  it('should expose portable hosting mappings across AWS, GCP, Oracle Cloud, Heroku, Fly.io, and self-hosted', () => {
    const providers: ReadonlyArray<MediaHostProvider> = ['aws', 'gcp', 'oracle-cloud', 'heroku', 'fly-io', 'self-hosted'];
    for (const provider of providers) {
      assert.ok(CLOUD_MEDIA_HOST_MAP[provider].compute);
      assert.ok(CLOUD_MEDIA_HOST_MAP[provider].tlsEdge);
      assert.ok(CLOUD_MEDIA_HOST_MAP[provider].storage);
    }
  });
});

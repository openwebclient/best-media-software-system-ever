import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveCdkAppDefaults } from '../defaults.ts';

describe('infra/config/defaults', () => {
  it('should resolve CDK context overrides with env and static fallbacks', () => {
    const ctx = new Map<string, unknown>([['stage', 'stg'], ['mode', 'unified']]);
    const cfg = resolveCdkAppDefaults((k) => ctx.get(k), {
      CDK_DEFAULT_ACCOUNT: '123456789012',
      CDK_DEFAULT_REGION: 'us-west-2',
    });
    assert.equal(cfg.stage, 'stg');
    assert.equal(cfg.mode, 'unified');
    assert.equal(cfg.account, '123456789012');
    assert.equal(cfg.region, 'us-west-2');
  });
});

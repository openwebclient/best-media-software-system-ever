import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { JellyfinHostStack } from '../jellyfinHostStack.ts';
import { UnifiedMediaPlatformStack } from '../unifiedMediaStack.ts';

describe('unifiedMediaStack', () => {
  it('should stitch SPA, Security Plane, and Jellyfin origins behind one CloudFront distribution', () => {
    const app = new cdk.App();
    const jf = new JellyfinHostStack(app, 'TestJfHost', { stage: 'dev', env: { account: '111122223333', region: 'us-east-1' } });
    const unified = new UnifiedMediaPlatformStack(app, 'TestUnified', {
      appName: 'openclient-media',
      environment: 'dev',
      securityPlaneApiDomain: 'api.example.com',
      jellyfinInstance: jf.instance,
      env: { account: '111122223333', region: 'us-east-1' },
    });
    assert.ok(unified.spa);
    const tpl = Template.fromStack(unified);
    tpl.resourceCountIs('AWS::CloudFront::Distribution', 1);
  });
});

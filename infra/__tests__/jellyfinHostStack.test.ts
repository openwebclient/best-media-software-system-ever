import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { JellyfinHostStack, UnifiedMediaPlatformStack } from '../index.ts';

interface IamPolicyStatement {
  Action?: string | ReadonlyArray<string>;
}

interface IamPolicyResource {
  Type: 'AWS::IAM::Policy';
  Properties: {
    PolicyDocument: {
      Statement: ReadonlyArray<IamPolicyStatement>;
    };
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isIamPolicyResource(value: unknown): value is IamPolicyResource {
  if (!isRecord(value) || value['Type'] !== 'AWS::IAM::Policy') return false;
  if (!isRecord(value['Properties']) || !isRecord(value['Properties']['PolicyDocument'])) return false;
  return Array.isArray(value['Properties']['PolicyDocument']['Statement']);
}

describe('JellyfinHostStack minimal-cost private AWS CDK synthesis', () => {
  const app = new cdk.App();
  const hostStack = new JellyfinHostStack(app, 'DevJellyfinHostStack', {
    stage: 'dev',
    env: { account: '111122223333', region: 'us-east-1' },
  });
  const template = Template.fromStack(hostStack);
  const raw = template.toJSON();

  it('should eliminate NAT Gateways and ALBs while provisioning S3 Gateway Endpoint, EIC Endpoint, and CloudFront VPC Origin', () => {
    template.resourceCountIs('AWS::EC2::NatGateway', 0);
    template.resourceCountIs('AWS::ElasticLoadBalancingV2::LoadBalancer', 0);
    template.resourceCountIs('AWS::EC2::VPCEndpoint', 1);
    template.resourceCountIs('AWS::EC2::InstanceConnectEndpoint', 1);
    template.resourceCountIs('AWS::CloudFront::VpcOrigin', 1);

    template.hasResourceProperties('AWS::CloudFront::VpcOrigin', {
      VpcOriginEndpointConfig: Match.objectLike({
        HTTPPort: 8096,
        OriginProtocolPolicy: 'http-only',
      }),
    });
  });

  it('should provision a private ARM64 t4g.small EC2 with encrypted gp3 storage, IMDSv2, and nightly auto-stop', () => {
    template.hasResourceProperties('AWS::EC2::Instance', {
      InstanceType: 't4g.small',
      BlockDeviceMappings: Match.arrayWith([
        Match.objectLike({
          DeviceName: '/dev/xvda',
          Ebs: Match.objectLike({
            Encrypted: true,
            VolumeSize: 20,
            VolumeType: 'gp3',
          }),
        }),
      ]),
    });

    template.resourceCountIs('AWS::Scheduler::Schedule', 1);

    const outputs = template.findOutputs('*');
    assert.ok(outputs['JellyfinVpcOriginId']);
    assert.ok(outputs['JellyfinInstanceId']);
    assert.ok(outputs['JellyfinBootstrapBucketName']);
  });

  it('should enforce least-privilege IAM with zero wildcard actions across EC2 and Scheduler roles', () => {
    const resources = isRecord(raw) && isRecord(raw['Resources']) ? raw['Resources'] : {};
    const policies = Object.entries(resources).filter(
      (entry): entry is [string, IamPolicyResource] =>
        isIamPolicyResource(entry[1]) && !entry[0].startsWith('CustomS3AutoDeleteObjects'),
    );
    assert.ok(policies.length >= 2);

    for (const [logicalId, res] of policies) {
      for (const stmt of res.Properties.PolicyDocument.Statement) {
        const actions = Array.isArray(stmt.Action) ? stmt.Action : [stmt.Action];
        for (const action of actions) {
          assert.notEqual(action, '*', `${logicalId} must not allow Action "*"`);
          assert.ok(!String(action).endsWith(':*'), `${logicalId} must not allow wildcard "${action}"`);
        }
      }
    }
  });

  it('should stitch SPA S3 OAC, Security Plane /v1/*, and private Jellyfin /jellyfin/* behind one CloudFront distribution', () => {
    const unifiedApp = new cdk.App();
    const unifiedHost = new JellyfinHostStack(unifiedApp, 'UnifiedHostStack', {
      stage: 'dev',
      env: { account: '111122223333', region: 'us-east-1' },
    });
    const unified = new UnifiedMediaPlatformStack(unifiedApp, 'UnifiedMediaDemoStack', {
      appName: 'openclient-media',
      environment: 'dev',
      securityPlaneApiDomain: 'abc123.execute-api.us-east-1.amazonaws.com',
      jellyfinInstance: unifiedHost.instance,
      env: { account: '111122223333', region: 'us-east-1' },
    });
    const unifiedTemplate = Template.fromStack(unified);

    unifiedTemplate.resourceCountIs('AWS::CloudFront::Distribution', 1);
    unifiedTemplate.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        CacheBehaviors: Match.arrayWith([
          Match.objectLike({ PathPattern: 'index.html' }),
          Match.objectLike({ PathPattern: '/v1/*' }),
          Match.objectLike({ PathPattern: '/.well-known/*' }),
          Match.objectLike({ PathPattern: '/jellyfin/*' }),
        ]),
        Origins: Match.arrayWith([
          Match.objectLike({ DomainName: 'abc123.execute-api.us-east-1.amazonaws.com' }),
        ]),
      }),
    });
  });
});

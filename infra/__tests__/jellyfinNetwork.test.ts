import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { createJellyfinPrivateNetwork } from '../jellyfinNetwork.ts';

describe('jellyfinNetwork', () => {
  it('should provision a zero-NAT isolated VPC with S3 Gateway Endpoint and EIC endpoint', () => {
    const app = new cdk.App();
    const stack = new cdk.Stack(app, 'TestNetworkStack');
    const net = createJellyfinPrivateNetwork(stack, 'openclient-jellyfin-dev', 8096);
    assert.ok(net.vpc);
    assert.ok(net.eicEndpoint);

    const template = Template.fromStack(stack);
    template.resourceCountIs('AWS::EC2::NatGateway', 0);
    template.resourceCountIs('AWS::EC2::VPCEndpoint', 1);
    template.resourceCountIs('AWS::EC2::InstanceConnectEndpoint', 1);
  });
});

import * as ec2 from 'aws-cdk-lib/aws-ec2';
import type { Construct } from 'constructs';

/** Private VPC, isolated subnet security groups, and EC2 Instance Connect Endpoint for Jellyfin. */
export interface JellyfinNetworkResources {
  readonly vpc: ec2.Vpc;
  readonly jellyfinSecurityGroup: ec2.SecurityGroup;
  readonly eicEndpoint: ec2.CfnInstanceConnectEndpoint;
}

/**
 * Provisions a zero-NAT isolated VPC with an S3 Gateway Endpoint, strict security groups,
 * and a private EC2 Instance Connect Endpoint for operator SSH access.
 */
export const createJellyfinPrivateNetwork = (
  scope: Construct,
  prefix: string,
  jellyfinPort: number,
): JellyfinNetworkResources => {
  const vpc = new ec2.Vpc(scope, 'JellyfinPrivateVpc', {
    vpcName: `${prefix}-vpc`,
    maxAzs: 1,
    natGateways: 0,
    subnetConfiguration: [
      {
        name: 'PrivateJellyfin',
        subnetType: ec2.SubnetType.PRIVATE_ISOLATED,
        cidrMask: 24,
      },
    ],
  });

  vpc.addGatewayEndpoint('S3GatewayEndpoint', {
    service: ec2.GatewayVpcEndpointAwsService.S3,
  });

  const eicSecurityGroup = new ec2.SecurityGroup(scope, 'EicEndpointSecurityGroup', {
    vpc,
    description: 'Security group for the zero-cost private EC2 Instance Connect Endpoint.',
    allowAllOutbound: false,
  });

  const jellyfinSecurityGroup = new ec2.SecurityGroup(scope, 'JellyfinInstanceSecurityGroup', {
    vpc,
    description: 'Private Jellyfin host SG permitting only CloudFront VPC Origin and EIC SSH.',
    allowAllOutbound: true,
  });

  eicSecurityGroup.addEgressRule(jellyfinSecurityGroup, ec2.Port.tcp(22), 'SSH via EIC Endpoint');
  jellyfinSecurityGroup.addIngressRule(eicSecurityGroup, ec2.Port.tcp(22), 'Private SSH via EIC Endpoint');
  jellyfinSecurityGroup.addIngressRule(
    ec2.Peer.ipv4(vpc.vpcCidrBlock),
    ec2.Port.tcp(jellyfinPort),
    'CloudFront VPC Origin private ENI ingress to Jellyfin HTTP/WebSocket port',
  );

  const isolatedSubnetId = vpc.isolatedSubnets[0]?.subnetId ?? '';
  const eicEndpoint = new ec2.CfnInstanceConnectEndpoint(scope, 'JellyfinEicEndpoint', {
    subnetId: isolatedSubnetId,
    securityGroupIds: [eicSecurityGroup.securityGroupId],
    preserveClientIp: false,
  });

  return { vpc, jellyfinSecurityGroup, eicEndpoint };
};

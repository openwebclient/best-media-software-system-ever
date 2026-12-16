import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as s3 from 'aws-cdk-lib/aws-s3';
import type * as scheduler from 'aws-cdk-lib/aws-scheduler';
import type { Construct } from 'constructs';
import { resolveMediaHostPolicy } from './cloudMediaHostSpec.ts';
import { attachNightlyAutoStopSchedule } from './jellyfinAutoStop.ts';
import { buildJellyfinBootstrapUserData } from './jellyfinUserData.ts';

/**
 * Configuration for provisioning a zero-ALB, zero-NAT private EC2 Jellyfin host behind CloudFront VPC Origin.
 */
export interface JellyfinHostStackProps extends cdk.StackProps {
  stage: string;
  basePath?: string;
  instanceType?: ec2.InstanceType;
  volumeSizeGb?: number;
  imageTarballKey?: string;
  enableAutoStopSchedule?: boolean;
  autoStopScheduleExpression?: string;
}

const JELLYFIN_PORT = 8096;

/**
 * Minimal-cost AWS CDK stack hosting `jellyfin/jellyfin:latest` on a private ARM64 EC2 instance
 * reachable solely via CloudFront VPC Origin (`$0` ALB, `$0` NAT Gateway, `$0` public IPv4).
 */
export class JellyfinHostStack extends cdk.Stack {
  readonly vpc: ec2.Vpc;
  readonly bootstrapBucket: s3.Bucket;
  readonly instance: ec2.Instance;
  readonly vpcOrigin: cloudfront.CfnVpcOrigin;
  readonly eicEndpoint: ec2.CfnInstanceConnectEndpoint;
  readonly autoStopSchedule?: scheduler.CfnSchedule;

  constructor(scope: Construct, id: string, props: JellyfinHostStackProps) {
    super(scope, id, props);

    const prefix = `openclient-jellyfin-${props.stage}`;
    const hostPolicy = resolveMediaHostPolicy({
      stage: props.stage,
      provider: 'aws',
      basePath: props.basePath,
      volumeSizeGb: props.volumeSizeGb,
      enableAutoStopSchedule: props.enableAutoStopSchedule,
    });

    const isProd = hostPolicy.isProduction;
    const removalPolicy = hostPolicy.retainStatefulVolumes
      ? cdk.RemovalPolicy.RETAIN
      : cdk.RemovalPolicy.DESTROY;

    this.vpc = new ec2.Vpc(this, 'JellyfinPrivateVpc', {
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

    this.vpc.addGatewayEndpoint('S3GatewayEndpoint', {
      service: ec2.GatewayVpcEndpointAwsService.S3,
    });

    this.bootstrapBucket = new s3.Bucket(this, 'JellyfinBootstrapBucket', {
      encryption: s3.BucketEncryption.S3_MANAGED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      enforceSSL: true,
      removalPolicy,
      autoDeleteObjects: !isProd,
      lifecycleRules: [
        {
          id: 'AbortStaleMultipartUploads',
          abortIncompleteMultipartUploadAfter: cdk.Duration.days(1),
        },
        {
          id: 'ExpireTemporaryBootstrapUploads',
          prefix: 'bootstrap/',
          expiration: cdk.Duration.days(hostPolicy.bootstrapRetentionDays),
        },
      ],
    });

    const eicSecurityGroup = new ec2.SecurityGroup(this, 'EicEndpointSecurityGroup', {
      vpc: this.vpc,
      description: 'Security group for the zero-cost private EC2 Instance Connect Endpoint.',
      allowAllOutbound: false,
    });

    const jellyfinSecurityGroup = new ec2.SecurityGroup(this, 'JellyfinInstanceSecurityGroup', {
      vpc: this.vpc,
      description: 'Private Jellyfin host SG permitting only CloudFront VPC Origin and EIC SSH.',
      allowAllOutbound: true,
    });

    eicSecurityGroup.addEgressRule(jellyfinSecurityGroup, ec2.Port.tcp(22), 'SSH via EIC Endpoint');
    jellyfinSecurityGroup.addIngressRule(eicSecurityGroup, ec2.Port.tcp(22), 'Private SSH via EIC Endpoint');
    jellyfinSecurityGroup.addIngressRule(
      ec2.Peer.ipv4(this.vpc.vpcCidrBlock),
      ec2.Port.tcp(JELLYFIN_PORT),
      'CloudFront VPC Origin private ENI ingress to Jellyfin HTTP/WebSocket port',
    );

    const isolatedSubnetId = this.vpc.isolatedSubnets[0]?.subnetId ?? '';
    this.eicEndpoint = new ec2.CfnInstanceConnectEndpoint(this, 'JellyfinEicEndpoint', {
      subnetId: isolatedSubnetId,
      securityGroupIds: [eicSecurityGroup.securityGroupId],
      preserveClientIp: false,
    });

    const instanceRole = new iam.Role(this, 'JellyfinInstanceRole', {
      roleName: `${prefix}-ec2-role`,
      description: 'Least-privilege role pulling pre-staged Jellyfin tarball and sample media from S3.',
      assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
    });

    instanceRole.addToPolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: ['s3:GetObject'],
        resources: [`${this.bootstrapBucket.bucketArn}/*`],
      }),
    );
    instanceRole.addToPolicy(
      new iam.PolicyStatement({
        effect: iam.Effect.ALLOW,
        actions: ['s3:ListBucket'],
        resources: [this.bootstrapBucket.bucketArn],
      }),
    );

    this.instance = new ec2.Instance(this, 'JellyfinHostInstance', {
      vpc: this.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      securityGroup: jellyfinSecurityGroup,
      role: instanceRole,
      instanceType: props.instanceType ?? ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.SMALL),
      machineImage: ec2.MachineImage.latestAmazonLinux2023({ cpuType: ec2.AmazonLinuxCpuType.ARM_64 }),
      requireImdsv2: true,
      blockDevices: [
        {
          deviceName: '/dev/xvda',
          volume: ec2.BlockDeviceVolume.ebs(props.volumeSizeGb ?? 20, {
            volumeType: ec2.EbsDeviceVolumeType.GP3,
            encrypted: true,
            deleteOnTermination: !isProd,
          }),
        },
      ],
      userData: buildJellyfinBootstrapUserData({
        bootstrapBucketName: this.bootstrapBucket.bucketName,
        imageTarballKey: props.imageTarballKey ?? 'images/jellyfin-arm64.tar.gz',
        basePath: props.basePath ?? '/jellyfin',
        containerPort: JELLYFIN_PORT,
      }),
    });

    const instanceArn = this.formatArn({
      service: 'ec2',
      resource: 'instance',
      resourceName: this.instance.instanceId,
    });

    this.vpcOrigin = new cloudfront.CfnVpcOrigin(this, 'JellyfinVpcOrigin', {
      vpcOriginEndpointConfig: {
        arn: instanceArn,
        name: `${prefix}-vpc-origin`,
        httpPort: JELLYFIN_PORT,
        httpsPort: 443,
        originProtocolPolicy: 'http-only',
      },
    });

    if (props.enableAutoStopSchedule ?? !isProd) {
      this.autoStopSchedule = attachNightlyAutoStopSchedule(this, {
        prefix,
        instanceId: this.instance.instanceId,
        scheduleExpression: props.autoStopScheduleExpression ?? 'cron(0 2 * * ? *)',
      });
    }

    new cdk.CfnOutput(this, 'JellyfinVpcOriginId', {
      value: this.vpcOrigin.attrId,
      description: 'CloudFront VPC Origin ID attached to /jellyfin/* on BuildOnceSpaConstruct.',
    });
    new cdk.CfnOutput(this, 'JellyfinInstanceId', {
      value: this.instance.instanceId,
      description: 'EC2 instance ID for on-demand start/stop commands.',
    });
    new cdk.CfnOutput(this, 'JellyfinBootstrapBucketName', {
      value: this.bootstrapBucket.bucketName,
      description: 'Private S3 bucket storing jellyfin-arm64.tar.gz and sample DirectPlay media.',
    });
  }
}

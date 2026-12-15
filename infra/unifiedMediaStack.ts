import * as cdk from 'aws-cdk-lib';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import type * as ec2 from 'aws-cdk-lib/aws-ec2';
import type { Construct } from 'constructs';
import { BuildOnceSpaConstruct } from '@build-once-spa/cdk-spa-preview';

/**
 * Configuration stitching Build-Once SPA (`/*`), Security Plane (`/v1/*`), and private
 * Jellyfin EC2 (`/jellyfin/*`) behind one HTTPS/WSS CloudFront distribution.
 */
export interface UnifiedMediaPlatformStackProps extends cdk.StackProps {
  appName: string;
  environment: string;
  securityPlaneApiDomain: string;
  jellyfinInstance: ec2.IInstance;
  jellyfinPort?: number;
}

/**
 * Unified single-origin CloudFront stack eliminating CORS and mixed-content issues across
 * static SPA releases, Security Plane HTTP APIs, and private Jellyfin REST + WebSocket streams.
 */
export class UnifiedMediaPlatformStack extends cdk.Stack {
  readonly spa: BuildOnceSpaConstruct;

  constructor(scope: Construct, id: string, props: UnifiedMediaPlatformStackProps) {
    super(scope, id, props);

    const securityPlaneOrigin = new origins.HttpOrigin(props.securityPlaneApiDomain, {
      protocolPolicy: cloudfront.OriginProtocolPolicy.HTTPS_ONLY,
    });

    const jellyfinOrigin = origins.VpcOrigin.withEc2Instance(props.jellyfinInstance, {
      httpPort: props.jellyfinPort ?? 8096,
      protocolPolicy: cloudfront.OriginProtocolPolicy.HTTP_ONLY,
    });

    this.spa = new BuildOnceSpaConstruct(this, 'MediaSpa', {
      appName: props.appName,
      environment: props.environment,
      additionalBehaviors: {
        '/v1/*': {
          origin: securityPlaneOrigin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
        '/.well-known/*': {
          origin: securityPlaneOrigin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD_OPTIONS,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
        '/jellyfin/*': {
          origin: jellyfinOrigin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER,
        },
      },
    });
  }
}

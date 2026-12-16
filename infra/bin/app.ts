#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { BuildOnceSpaConstruct } from '@build-once-spa/cdk-spa-preview';
import { JellyfinHostStack } from '../jellyfinHostStack.ts';
import { UnifiedMediaPlatformStack } from '../unifiedMediaStack.ts';

const app = new cdk.App();
const stage = String(app.node.tryGetContext('stage') ?? process.env['STAGE'] ?? 'dev');
const mode = String(app.node.tryGetContext('mode') ?? 'spa');
const env = {
  account: process.env['CDK_DEFAULT_ACCOUNT'],
  region: process.env['CDK_DEFAULT_REGION'] ?? 'us-east-1',
};

if (mode === 'unified') {
  const securityPlaneApiDomain = String(
    app.node.tryGetContext('securityPlaneApiDomain') ?? 'api.dev.openclient.local',
  );
  const jellyfin = new JellyfinHostStack(app, `OpenClientJellyfinHost-${stage}`, { stage, env });
  new UnifiedMediaPlatformStack(app, `OpenClientUnifiedMedia-${stage}`, {
    appName: 'openclient-media',
    environment: stage,
    securityPlaneApiDomain,
    jellyfinInstance: jellyfin.instance,
    env,
  });
} else {
  const stack = new cdk.Stack(app, `OpenClientMediaSpa-${stage}`, { env });
  new BuildOnceSpaConstruct(stack, 'MediaSpa', {
    appName: 'openclient-media',
    environment: stage,
  });
}

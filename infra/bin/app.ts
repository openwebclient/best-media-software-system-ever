#!/usr/bin/env node
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import * as cdk from 'aws-cdk-lib';
import { BuildOnceSpaConstruct } from '@build-once-spa/cdk-spa-preview';
import { resolveCdkAppDefaults } from '../config/index.ts';
import { JellyfinHostStack } from '../jellyfinHostStack.ts';
import { UnifiedMediaPlatformStack } from '../unifiedMediaStack.ts';

/** Builds the AWS CDK application graph for `spa` or `unified` deployment modes. */
export const createMediaCdkApp = (app = new cdk.App()): cdk.App => {
  const cfg = resolveCdkAppDefaults((key) => app.node.tryGetContext(key));
  const env: cdk.Environment = { ...(cfg.account !== undefined ? { account: cfg.account } : {}), region: cfg.region };

  if (cfg.mode === 'unified') {
    const jellyfin = new JellyfinHostStack(app, `OpenClientJellyfinHost-${cfg.stage}`, { stage: cfg.stage, env });
    new UnifiedMediaPlatformStack(app, `OpenClientUnifiedMedia-${cfg.stage}`, {
      appName: cfg.appName,
      environment: cfg.stage,
      securityPlaneApiDomain: cfg.securityPlaneApiDomain,
      jellyfinInstance: jellyfin.instance,
      env,
    });
  } else {
    const stack = new cdk.Stack(app, `OpenClientMediaSpa-${cfg.stage}`, { env });
    new BuildOnceSpaConstruct(stack, 'MediaSpa', {
      appName: cfg.appName,
      environment: cfg.stage,
    });
  }
  return app;
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  createMediaCdkApp();
}

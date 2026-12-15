import { BuildOnceSpaConstruct } from '@build-once-spa/cdk-spa-preview';

/**
 * Builds validated `BuildOnceSpaConstructProps` for `best-media-software-system-ever`,
 * mapping single-repo hosting config onto `@build-once-spa/cdk-spa-preview`.
 */
export function createMediaHostingProps(config = {}) {
  return {
    appName: config.appName || 'openclient-media',
    environment: config.environment || 'dev',
    previewPrefix: config.previewPrefix,
    releasePrefix: config.releasePrefix,
    previewRetentionDays: config.previewRetentionDays ?? 14,
    noncurrentVersionExpirationDays: config.noncurrentVersionExpirationDays,
    removalPolicy: config.removalPolicy,
    priceClass: config.priceClass,
    previewAccessControl: config.previewAccessControl,
    canary: config.canary,
    domain: config.domain,
  };
}

/**
 * Thin AWS CDK hosting wiring for `best-media-software-system-ever`.
 * Drop into any CDK Stack inside this repo's `infra/` folder and run `cdk deploy`
 * from any CI workflow runner (GitHub Actions, GitLab CI, CodeBuild, or local CLI).
 */
export function attachMediaHosting(scope, id, config = {}) {
  return new BuildOnceSpaConstruct(scope, id, createMediaHostingProps(config));
}

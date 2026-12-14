import { BuildOnceSpaConstruct } from '@build-once-spa/cdk-spa-preview';

/**
 * Thin AWS CDK hosting wiring for `best-media-software-system-ever`.
 * Strictly consumes `BuildOnceSpaConstruct` from `@build-once-spa/cdk-spa-preview`
 * rather than re-implementing S3 OAC, CloudFront Functions, preview gating, or
 * cache-varied canary routing.
 */
export function attachMediaHosting(scope, id, config = {}) {
  return new BuildOnceSpaConstruct(scope, id, {
    appName: config.appName || 'openclient-media',
    environmentName: config.environmentName || 'dev',
    previewRetentionDays: config.previewRetentionDays ?? 14,
    previewAccessControl: config.previewAccessControl,
    canary: config.canary,
    customDomain: config.customDomain,
  });
}

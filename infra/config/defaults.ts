/** Composition-root defaults for AWS CDK media infrastructure deployment. */
export interface CdkAppDefaults {
  readonly appName: string;
  readonly stage: string;
  readonly mode: string;
  readonly securityPlaneApiDomain: string;
  readonly account: string | undefined;
  readonly region: string;
}

/**
 * Resolves AWS CDK app stage, account, region, and topology mode from CDK context
 * and `process.env` at the `infra/bin/app.ts` composition root.
 */
export const resolveCdkAppDefaults = (
  tryGetContext: (key: string) => unknown,
  env: Readonly<Record<string, string | undefined>> = process.env,
): CdkAppDefaults => {
  return Object.freeze({
    appName: 'openclient-media',
    stage: String(tryGetContext('stage') ?? env['STAGE'] ?? 'dev'),
    mode: String(tryGetContext('mode') ?? 'spa'),
    securityPlaneApiDomain: String(tryGetContext('securityPlaneApiDomain') ?? 'api.dev.openclient.local'),
    account: env['CDK_DEFAULT_ACCOUNT'],
    region: env['CDK_DEFAULT_REGION'] ?? 'us-east-1',
  });
};

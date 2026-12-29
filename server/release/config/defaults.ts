/** Composition-root release metadata defaults resolved from environment or explicit overrides. */
export interface ReleaseDefaults {
  readonly commitSha: string;
  readonly ref: string;
  readonly registryUrl: string | undefined;
  readonly localPackagesRoot: string;
}

/**
 * Resolves release composition defaults at the composition-root config boundary.
 * Explicit caller overrides take precedence over `process.env` and static fallbacks.
 */
export const resolveReleaseDefaults = (overrides: {
  readonly commitSha?: string;
  readonly ref?: string;
  readonly registryUrl?: string;
  readonly localPackagesRoot?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
} = {}): ReleaseDefaults => {
  const env = overrides.env ?? (typeof process !== 'undefined' ? process.env : {});
  return Object.freeze({
    commitSha: overrides.commitSha || env['GITHUB_SHA'] || '1111aaaa2222bbbb',
    ref: overrides.ref || env['GITHUB_REF_NAME'] || 'main',
    registryUrl: overrides.registryUrl ?? env['NPM_REGISTRY_URL'],
    localPackagesRoot: overrides.localPackagesRoot || env['COMPONENT_REGISTRY_LOCAL_ROOT'] || './dist-packages',
  });
};

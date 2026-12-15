import {
  createRegistryConfig,
  renderNpmrc,
  syncConsumerPackageDependencies,
  type ConsumerDependencySyncReport,
  type FetchLike,
} from '@build-once-spa/npm-publisher';
import {
  COMPONENT_PACKAGE_SCOPE,
  COMPONENT_PACKAGE_SPECS,
} from 'shared-browser-client-components';

/** Registry resolution options for syncing published `@openwebclient/*` component packages. */
export interface ResolveComposerComponentRegistryOptions {
  registryUrl?: string;
  scope?: string;
  version?: string;
  authTokenEnv?: string;
  mode?: 'registry' | 'local-file';
  localPackagesRoot?: string;
  verifyOnRegistry?: boolean;
  fetchImpl?: FetchLike;
  authToken?: string | null;
}

/** Immutable release provenance metadata recording the resolved component registry and package list. */
export interface ComponentRegistryProvenance {
  readonly scope: string;
  readonly registryUrl: string;
  readonly packages: ReadonlyArray<string>;
}

/**
 * Resolves all published `@openwebclient/sbc-*` component packages consumed by the
 * composer layer against any injected npm registry (or local `dist-packages/`
 * during offline development) by delegating directly to `@build-once-spa/npm-publisher`.
 */
export async function resolveComposerComponentRegistry(
  options: ResolveComposerComponentRegistryOptions = {},
): Promise<ConsumerDependencySyncReport> {
  const version = options.version || '0.1.0';
  const localRoot = options.localPackagesRoot || '../shared-browser-client-components/dist-packages';
  const scope = options.scope || COMPONENT_PACKAGE_SCOPE;

  return syncConsumerPackageDependencies({
    registryUrl: options.registryUrl,
    scope,
    authTokenEnv: options.authTokenEnv,
    mode: options.mode ?? 'registry',
    verifyOnRegistry: options.verifyOnRegistry,
    fetchImpl: options.fetchImpl,
    authToken: options.authToken,
    packages: COMPONENT_PACKAGE_SPECS.map((spec) => ({
      name: spec.name,
      version,
      localPath: `${localRoot}/${spec.dirName}`,
    })),
  });
}

export function renderComposerNpmrc(options: {
  registryUrl?: string;
  scope?: string;
  authTokenEnv?: string;
} = {}): string {
  const config = createRegistryConfig({
    registryUrl: options.registryUrl,
    scope: options.scope || COMPONENT_PACKAGE_SCOPE,
    authTokenEnv: options.authTokenEnv,
  });
  return renderNpmrc(config);
}

export function buildComponentRegistryProvenance(options: {
  registryUrl?: string;
  scope?: string;
} = {}): ComponentRegistryProvenance {
  const config = createRegistryConfig({
    registryUrl: options.registryUrl,
    scope: options.scope || COMPONENT_PACKAGE_SCOPE,
  });
  return Object.freeze({
    scope: config.scope || COMPONENT_PACKAGE_SCOPE,
    registryUrl: config.registryUrl,
    packages: COMPONENT_PACKAGE_SPECS.map((spec) => spec.name),
  });
}

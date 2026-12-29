import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createRegistryConfig,
  renderNpmrc,
  syncConsumerPackageDependencies,
  type ConsumerDependencySyncReport,
  type FetchLike,
} from '@build-once-spa/npm-publisher';
import { resolveReleaseDefaults } from './config/index.ts';

/** Canonical npm scope for granular `@openwebclient/*` component packages. */
export const COMPONENT_PACKAGE_SCOPE = '@openwebclient';

/** Minimal package metadata for a consumed `@openwebclient/*` component package. */
export interface ComposerComponentPackageSpec {
  readonly name: string;
  readonly dirName: string;
}

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Reads the composer's consumed `@openwebclient/*` packages directly from `package.json`. */
export const loadComposerComponentPackageSpecs = (
  packageJsonPath = path.join(REPO_ROOT, 'package.json'),
): ReadonlyArray<ComposerComponentPackageSpec> => {
  const raw = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8')) as {
    dependencies?: Record<string, string>;
  };
  const prefix = `${COMPONENT_PACKAGE_SCOPE}/`;
  return Object.freeze(
    Object.keys(raw.dependencies ?? {})
      .filter((name) => name.startsWith(prefix))
      .sort()
      .map((name) => ({ name, dirName: name.slice(prefix.length) })),
  );
};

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
export const resolveComposerComponentRegistry = async (
  options: ResolveComposerComponentRegistryOptions = {},
): Promise<ConsumerDependencySyncReport> => {
  const version = options.version || '0.1.0';
  const localRoot = options.localPackagesRoot || resolveReleaseDefaults().localPackagesRoot;
  const scope = options.scope || COMPONENT_PACKAGE_SCOPE;

  return syncConsumerPackageDependencies({
    ...(options.registryUrl !== undefined ? { registryUrl: options.registryUrl } : {}),
    scope,
    ...(options.authTokenEnv !== undefined ? { authTokenEnv: options.authTokenEnv } : {}),
    mode: options.mode ?? 'registry',
    ...(options.verifyOnRegistry !== undefined ? { verifyOnRegistry: options.verifyOnRegistry } : {}),
    ...(options.fetchImpl !== undefined ? { fetchImpl: options.fetchImpl } : {}),
    ...(options.authToken !== undefined ? { authToken: options.authToken } : {}),
    packages: loadComposerComponentPackageSpecs().map((spec) => ({
      name: spec.name,
      version,
      localPath: `${localRoot}/${spec.dirName}`,
    })),
  });
};

export const renderComposerNpmrc = (options: {
  registryUrl?: string;
  scope?: string;
  authTokenEnv?: string;
} = {}): string => {
  const config = createRegistryConfig({
    ...(options.registryUrl !== undefined ? { registryUrl: options.registryUrl } : {}),
    scope: options.scope || COMPONENT_PACKAGE_SCOPE,
    ...(options.authTokenEnv !== undefined ? { authTokenEnv: options.authTokenEnv } : {}),
  });
  return renderNpmrc(config);
};

export const buildComponentRegistryProvenance = (options: {
  registryUrl?: string;
  scope?: string;
} = {}): ComponentRegistryProvenance => {
  const config = createRegistryConfig({
    ...(options.registryUrl !== undefined ? { registryUrl: options.registryUrl } : {}),
    scope: options.scope || COMPONENT_PACKAGE_SCOPE,
  });
  return Object.freeze({
    scope: config.scope || COMPONENT_PACKAGE_SCOPE,
    registryUrl: config.registryUrl,
    packages: loadComposerComponentPackageSpecs().map((spec) => spec.name),
  });
};

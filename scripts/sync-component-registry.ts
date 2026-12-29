#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveComposerComponentRegistry } from '#release/componentRegistry';
import { resolveScriptEnvDefaults } from './config/index.ts';

/** Parsed options for syncing `@openwebclient/*` component dependencies. */
export interface RegistrySyncArgs {
  readonly registryUrl: string | undefined;
  readonly mode: 'registry' | 'local-file';
  readonly verifyOnRegistry: boolean;
  readonly writeNpmrc: boolean;
}

/** Parses CLI flags and composition-root defaults for `sync-component-registry`. */
export const parseRegistrySyncArgs = (
  args: readonly string[],
  envDefaults = resolveScriptEnvDefaults(),
): RegistrySyncArgs => {
  const registryIdx = args.indexOf('--registry');
  const flagUrl = registryIdx >= 0 ? args[registryIdx + 1] : undefined;
  return {
    registryUrl: flagUrl || envDefaults.npmRegistryUrl,
    mode: args.includes('--local') ? 'local-file' : 'registry',
    verifyOnRegistry: args.includes('--verify'),
    writeNpmrc: args.includes('--write-npmrc'),
  };
};

/** Resolves and optionally writes `.npmrc` for `@openwebclient/*` component packages. */
export const runSyncComponentRegistry = async (args: readonly string[], cwd = process.cwd()) => {
  const parsed = parseRegistrySyncArgs(args);
  const report = await resolveComposerComponentRegistry({
    ...(parsed.registryUrl !== undefined ? { registryUrl: parsed.registryUrl } : {}),
    mode: parsed.mode,
    verifyOnRegistry: parsed.verifyOnRegistry,
  });

  if (parsed.writeNpmrc) {
    await fs.writeFile(path.resolve(cwd, '.npmrc'), report.npmrc, 'utf8');
  }
  return report;
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runSyncComponentRegistry(process.argv.slice(2))
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      if (!report.ok) process.exit(1);
    })
    .catch((err: unknown) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    });
}

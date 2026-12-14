#!/usr/bin/env node
import { resolveComposerComponentRegistry } from '../src/release/componentRegistry.ts';

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const registryIdx = args.indexOf('--registry');
  const registryUrl =
    (registryIdx >= 0 ? args[registryIdx + 1] : undefined) || process.env['NPM_REGISTRY_URL'];
  const mode = args.includes('--local') ? 'local-file' : 'registry';
  const verifyOnRegistry = args.includes('--verify');

  const report = await resolveComposerComponentRegistry({
    registryUrl,
    mode,
    verifyOnRegistry,
  });

  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exit(1);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});

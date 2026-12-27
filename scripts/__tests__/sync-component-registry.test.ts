import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseRegistrySyncArgs, runSyncComponentRegistry } from '../sync-component-registry.ts';

describe('sync-component-registry script', () => {
  it('should parse --registry, --local, --verify, and --write-npmrc flags', async () => {
    const args = parseRegistrySyncArgs(['--registry', 'https://npm.example.com/', '--local', '--verify', '--write-npmrc']);
    assert.equal(args.registryUrl, 'https://npm.example.com/');
    assert.equal(args.mode, 'local-file');
    assert.equal(args.verifyOnRegistry, true);
    assert.equal(args.writeNpmrc, true);

    const report = await runSyncComponentRegistry(['--registry', 'https://npm.example.com/', '--local']);
    assert.equal(report.ok, true);
  });
});

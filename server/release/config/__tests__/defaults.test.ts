import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveReleaseDefaults } from '../defaults.ts';

describe('src/config/defaults', () => {
  it('should resolve release defaults from injected env and explicit overrides', () => {
    const fromEnv = resolveReleaseDefaults({
      env: {
        GITHUB_SHA: 'deadbeef1234',
        GITHUB_REF_NAME: 'release/v1',
        NPM_REGISTRY_URL: 'https://registry.example.com/',
        COMPONENT_REGISTRY_LOCAL_ROOT: './custom-pkgs',
      },
    });
    assert.equal(fromEnv.commitSha, 'deadbeef1234');
    assert.equal(fromEnv.ref, 'release/v1');
    assert.equal(fromEnv.registryUrl, 'https://registry.example.com/');
    assert.equal(fromEnv.localPackagesRoot, './custom-pkgs');

    const overridden = resolveReleaseDefaults({
      commitSha: 'override-sha',
      ref: 'feat/test',
      env: { GITHUB_SHA: 'ignored' },
    });
    assert.equal(overridden.commitSha, 'override-sha');
    assert.equal(overridden.ref, 'feat/test');
  });
});

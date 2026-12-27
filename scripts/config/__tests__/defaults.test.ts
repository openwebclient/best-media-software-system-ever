import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  resolveChromeSmokeDefaults,
  resolveLiveVerifyDefaults,
  resolveScriptEnvDefaults,
  resolveSsrScriptDefaults,
} from '../defaults.ts';

describe('scripts/config/defaults', () => {
  it('should resolve script env, SSR, Chrome smoke, and live verify defaults', () => {
    const envCfg = resolveScriptEnvDefaults({ JELLYFIN_SERVER_URL: 'https://jf.local', NPM_REGISTRY_URL: 'https://npm.local' });
    assert.equal(envCfg.jellyfinServerUrl, 'https://jf.local');
    assert.equal(envCfg.npmRegistryUrl, 'https://npm.local');

    const ssr = resolveSsrScriptDefaults('/repo', { PORT: '5000', SSR_TARGET: 'tizen', SSR_BASE_PATH: '/app' });
    assert.equal(ssr.port, 5000);
    assert.equal(ssr.targetId, 'tizen');
    assert.equal(ssr.basePath, '/app');

    const chrome = resolveChromeSmokeDefaults({ CHROME_PATH: '/custom/chrome' });
    assert.equal(chrome.chromeBins[0], '/custom/chrome');

    const live = resolveLiveVerifyDefaults({ GITHUB_SHA: 'abc123 ' });
    assert.equal(live.expectedSha, 'abc123');
  });
});

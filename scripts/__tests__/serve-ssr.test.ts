import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseSsrTargetConfig } from '../serve-ssr.ts';

describe('serve-ssr script', () => {
  it('should parse valid target JSON manifests and reject invalid JSON', () => {
    const cfg = parseSsrTargetConfig(JSON.stringify({ targetId: 'desktop-web', displayName: 'Desktop' }), 'targets/desktop-web.json');
    assert.equal(cfg.targetId, 'desktop-web');
    assert.equal(cfg.displayName, 'Desktop');
    assert.throws(() => parseSsrTargetConfig('{}', 'bad.json'), /Invalid target manifest/);
  });
});

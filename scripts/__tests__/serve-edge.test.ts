import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createStaticEdgeServer, parseEdgeServerArgs } from '../serve-edge.ts';

describe('serve-edge script', () => {
  it('should parse --dist and --port flags and construct an HTTP server instance', () => {
    const parsed = parseEdgeServerArgs(['--dist', 'custom-dist', '--port', '8081'], '/repo');
    assert.equal(parsed.distDir, '/repo/custom-dist');
    assert.equal(parsed.port, 8081);

    const server = createStaticEdgeServer(parsed.distDir);
    assert.ok(server);
  });
});

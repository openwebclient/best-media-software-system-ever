import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isSmokeReportPassing, parseVerifyArgs, pollVersionManifest } from '../verify-live-origin.ts';

describe('verify-live-origin script', () => {
  it('should parse URL/SHA flags and poll version.json until SHA matches', async () => {
    const opts = parseVerifyArgs(['--url', 'https://app.example.com', '--expected-sha', 'abc123', '--attempts', '2', '--interval-ms', '1']);
    assert.equal(opts.url, 'https://app.example.com/');
    assert.equal(opts.expectedSha, 'abc123');

    let calls = 0;
    const res = await pollVersionManifest(opts, async () => {
      calls += 1;
      return new Response(JSON.stringify({ commitSha: calls === 1 ? 'old' : 'abc123def' }), { status: 200 });
    });
    assert.equal(res.attempt, 2);

    assert.equal(
      isSmokeReportPassing({
        consoleErrors: [],
        pageExceptions: [],
        failedAssets: [],
        dom: { appNonEmpty: true, hasSideNav: true },
        layoutChecks: [{ width: 1280, height: 800, layoutMode: 'desktop-standard', navChrome: 'top-bar', sideNavLayout: 'top-bar', horizontalOverflowPx: 0, violations: [], ok: true }],
      }),
      true,
    );
  });
});

import assert from 'node:assert/strict';
import path from 'node:path';
import { describe, it } from 'node:test';
import { parseQualifyArgs } from '../qualifyUxFloor.ts';
import {
  buildUxFloorProbeExpression, evaluateUxFloorSnapshot, QUALIFY_ROUTES, QUALIFY_VIEWPORTS,
  type UxFloorDomSnapshot,
} from '../qualifyUxFloorProbe.ts';

const cleanDom = (): UxFloorDomSnapshot => ({
  hasMainLandmark: true,
  hasSkipLink: true,
  hasActiveNavOrLiveRegion: true,
  unlabeledSelectors: [],
  undersizedTargets: [],
  containerClips: [],
  bodyFontPx: 16,
  horizontalOverflowPx: 0,
  cls: 0,
});

describe('qualifyUxFloor', () => {
  it('exposes 12 canonical routes and 3 viewport presets', () => {
    assert.equal(QUALIFY_ROUTES.length, 12);
    assert.deepEqual(QUALIFY_VIEWPORTS.map((v) => v.name), ['desktop-dark', 'desktop-light', 'mobile']);
  });

  it('parses --dist and --json-out CLI flags', () => {
    const parsed = parseQualifyArgs(['--dist', 'out', '--json-out', 'report.json'], '/repo');
    assert.equal(parsed.distDir, path.resolve('/repo', 'out'));
    assert.equal(parsed.jsonOut, path.resolve('/repo', 'report.json'));
  });

  it('builds a browser probe expression embedding minTargetPx', () => {
    const expr = buildUxFloorProbeExpression(44);
    assert.ok(expr.includes('44'));
    assert.ok(expr.includes('hasActiveNavOrLiveRegion'));
  });

  it('passes when all UX floor metrics are clean', () => {
    const mobile = QUALIFY_VIEWPORTS[2];
    assert.ok(mobile);
    const res = evaluateUxFloorSnapshot({
      route: '/', viewport: mobile, dom: cleanDom(), consoleErrorCount: 0, pageErrorCount: 0, httpErrorCount: 0,
    });
    assert.equal(res.ok, true);
    assert.equal(res.violations.length, 0);
  });

  it('flags missing status indicator, small body font, undersized targets, container clips, and runtime errors', () => {
    const mobile = QUALIFY_VIEWPORTS[2];
    assert.ok(mobile);
    const res = evaluateUxFloorSnapshot({
      route: '/browse',
      viewport: mobile,
      dom: {
        hasMainLandmark: false,
        hasSkipLink: false,
        hasActiveNavOrLiveRegion: false,
        unlabeledSelectors: ['button[0]'],
        undersizedTargets: [{ selector: 'button[1]', width: 89, height: 40 }],
        containerClips: [{ selector: 'a[0]', detail: 'clipped' }],
        bodyFontPx: 15,
        horizontalOverflowPx: 12,
        cls: 0.1,
      },
      consoleErrorCount: 1,
      pageErrorCount: 0,
      httpErrorCount: 1,
    });
    assert.equal(res.ok, false);
    const codes = new Set(res.violations.map((v) => v.code));
    assert.ok(codes.has('missing-main-landmark'));
    assert.ok(codes.has('missing-skip-link'));
    assert.ok(codes.has('missing-status-indicator'));
    assert.ok(codes.has('unlabeled-control'));
    assert.ok(codes.has('undersized-target'));
    assert.ok(codes.has('small-body-font'));
    assert.ok(codes.has('horizontal-overflow'));
    assert.ok(codes.has('container-clip'));
    assert.ok(codes.has('high-cls'));
    assert.ok(codes.has('console-or-page-errors'));
    assert.ok(codes.has('http-errors'));
  });
});

#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { isRecord, safeJsonParse } from '#utils';
import { findChromeBinary, findPageWsUrl, parseCdpMessage, recordCdpEvent, type CdpMessage, type SmokeReport } from './chromeCdpHelpers.ts';
import { extractDevToolsPort } from './chromeCdpPatterns.ts';
import { SCRIPT_DEFAULTS } from './config/scriptDefaults.ts';
import {
  buildUxFloorProbeExpression, evaluateUxFloorSnapshot, QUALIFY_ROUTES, QUALIFY_VIEWPORTS,
  type UxFloorDomSnapshot, type UxFloorRouteResult,
} from './qualifyUxFloorProbe.ts';
import { createStaticEdgeServer } from './serve-edge.ts';

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Parses `--dist` and `--json-out` CLI flags for UX Floor qualification. */
export const parseQualifyArgs = (args: readonly string[], cwd = process.cwd()): { distDir: string; jsonOut?: string } => {
  const dIdx = args.indexOf('--dist');
  const jIdx = args.indexOf('--json-out');
  const distDir = path.resolve(cwd, (dIdx !== -1 ? args[dIdx + 1] : undefined) || 'dist');
  const jsonArg = jIdx !== -1 ? args[jIdx + 1] : undefined;
  return jsonArg ? { distDir, jsonOut: path.resolve(cwd, jsonArg) } : { distDir };
};

const toDomSnapshot = (raw: unknown): UxFloorDomSnapshot => {
  const r = isRecord(raw) ? raw : {};
  const arr = (k: string): string[] => Array.isArray(r[k]) ? r[k].map((v) => String(v)) : [];

  const targets = Array.isArray(r['undersizedTargets'])
    ? r['undersizedTargets'].filter(isRecord).map((t) => ({ selector: String(t['selector'] ?? ''), width: Number(t['width'] ?? 0), height: Number(t['height'] ?? 0) }))
    : [];
  const clips = Array.isArray(r['containerClips'])
    ? r['containerClips'].filter(isRecord).map((c) => ({ selector: String(c['selector'] ?? ''), detail: String(c['detail'] ?? '') }))
    : [];

  return {
    hasMainLandmark: Boolean(r['hasMainLandmark']), hasSkipLink: Boolean(r['hasSkipLink']),
    hasActiveNavOrLiveRegion: Boolean(r['hasActiveNavOrLiveRegion']), unlabeledSelectors: arr('unlabeledSelectors'),
    undersizedTargets: targets, containerClips: clips, bodyFontPx: Number(r['bodyFontPx'] ?? 0),
    horizontalOverflowPx: Number(r['horizontalOverflowPx'] ?? 0), cls: Number(r['cls'] ?? 0),
  };
};

/** Runs headless Chrome UX Floor qualification across all 12 routes and 3 viewports. */
export const runUxFloorQualification = async (distDir: string): Promise<{ ok: boolean; checks: number; totalViolations: number; routes: UxFloorRouteResult[] }> => {
  const server = createStaticEdgeServer(distDir);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 4173}`;
  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-ux-qualify-'));
  const child = spawn(await findChromeBinary(), [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--no-first-run', '--disable-background-networking', '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let ws: WebSocket | null = null;
  try {
    const port = await new Promise<number>((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => reject(new Error('Timed out waiting for Chrome DevTools port')), SCRIPT_DEFAULTS.SMOKE_TIMEOUT_MS);
      child.stderr.on('data', (c: Buffer) => {
        buf += c.toString();
        const portNum = extractDevToolsPort(buf);
        if (portNum !== null) { clearTimeout(timer); resolve(portNum); }
      });
      child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Chrome exited (${String(code)}): ${buf}`)); });
    });
    const pageUrl = findPageWsUrl(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json());
    if (!pageUrl) throw new Error('No CDP page target found');

    ws = new WebSocket(pageUrl);
    await new Promise<void>((res, rej) => { ws?.addEventListener('open', () => res(), { once: true }); ws?.addEventListener('error', (e) => rej(new Error(String(e))), { once: true }); });

    let nextId = 1, loadFired = false;
    const pending = new Map<number, { resolve: (v: CdpMessage['result']) => void; reject: (e: Error) => void }>();
    const report: SmokeReport = { consoleErrors: [], pageExceptions: [], failedAssets: [], dom: {}, layoutChecks: [] };

    ws.addEventListener('message', (ev) => {
      const msg = parseCdpMessage(String(ev.data));
      const entry = msg.id !== undefined ? pending.get(msg.id) : undefined;
      if (msg.id !== undefined && entry) {
        pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else entry.resolve(msg.result);
        return;
      }
      recordCdpEvent(msg, report, () => { loadFired = true; });
    });

    const send = (method: string, params: Record<string, unknown> = {}): Promise<CdpMessage['result']> =>
      new Promise((resolve, reject) => { const id = nextId++; pending.set(id, { resolve, reject }); ws?.send(JSON.stringify({ id, method, params })); });

    await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Log.enable'), send('Network.enable')]);
    const routes: UxFloorRouteResult[] = [];

    for (const route of QUALIFY_ROUTES) {
      for (const vp of QUALIFY_VIEWPORTS) {
        await send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: vp.isMobile ? 2 : 1, mobile: vp.isMobile });
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: vp.colorScheme }] });

        const c0 = report.consoleErrors.length, p0 = report.pageExceptions.length, h0 = report.failedAssets.length;
        loadFired = false;
        await send('Page.navigate', { url: `${baseUrl}${route}` });

        const deadline = Date.now() + SCRIPT_DEFAULTS.NAV_TIMEOUT_MS;
        while (!loadFired && Date.now() < deadline) await sleep(100);
        await sleep(250);

        const res = await send('Runtime.evaluate', { expression: buildUxFloorProbeExpression(vp.minTargetPx), returnByValue: true });
        routes.push(evaluateUxFloorSnapshot({
          route, viewport: vp, dom: toDomSnapshot(safeJsonParse(String(res?.result?.value ?? '{}'))),
          consoleErrorCount: report.consoleErrors.length - c0, pageErrorCount: report.pageExceptions.length - p0, httpErrorCount: report.failedAssets.length - h0,
        }));
      }
    }

    const totalViolations = routes.reduce((sum, r) => sum + r.violations.length, 0);
    return { ok: totalViolations === 0, checks: routes.length, totalViolations, routes };
  } finally {
    try { ws?.close(); } catch { /* ignore */ }
    if (!child.killed) child.kill('SIGKILL');
    await fs.rm(userDataDir, { recursive: true, force: true }).catch(() => {});
    server.close();
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const { distDir, jsonOut } = parseQualifyArgs(process.argv.slice(2));
  const summary = await runUxFloorQualification(distDir);
  if (jsonOut) await fs.writeFile(jsonOut, JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ok: summary.ok, checks: summary.checks, totalViolations: summary.totalViolations, failed: summary.routes.filter((r) => !r.ok) }, null, 2));
  if (!summary.ok) process.exitCode = 1;
}

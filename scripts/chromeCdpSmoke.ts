import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { isRecord, safeJsonParse } from '#utils';
import { BOX_CONTAINMENT_EVAL_EXPRESSION, LAYOUT_INSPECTOR_EVAL_EXPRESSION, THEME_RESTORE_EVAL_EXPRESSION, THEME_TOGGLE_EVAL_EXPRESSION, type LayoutInspectorCheck, type ThemeToggleCheck } from './boxContainmentProbe.ts';
import { findChromeBinary, findPageWsUrl, parseCdpMessage, recordCdpEvent, type CdpMessage, type SmokeReport } from './chromeCdpHelpers.ts';
import { extractDevToolsPort } from './chromeCdpPatterns.ts';
import { SCRIPT_DEFAULTS } from './config/scriptDefaults.ts';

export { recordCdpEvent, type BoxContainmentViolation, type CdpMessage, type LayoutInspectorCheck, type SmokeReport, type ThemeToggleCheck, type ViewportContainmentCheck } from './chromeCdpHelpers.ts';

const RESIZE_SEQUENCE: ReadonlyArray<readonly [number, number]> = [[1280, 800], [768, 1024], [390, 844], [1280, 800], [1480, 900]];
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Launches system headless Chrome via CDP and verifies 0 errors, hydrated DOM, and bidirectional box containment. */
export const runChromeCdpSmoke = async (url: string, settleMs: number): Promise<SmokeReport> => {
  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-live-cdp-'));
  const child = spawn(await findChromeBinary(), [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--no-first-run', '--disable-background-networking', '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let ws: WebSocket | null = null;
  try {
    const port = await new Promise<number>((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => reject(new Error('Timed out waiting for Chrome DevTools port')), SCRIPT_DEFAULTS.SMOKE_TIMEOUT_MS);
      child.stderr.on('data', (chunk: Buffer) => {
        buf += chunk.toString();
        const portNum = extractDevToolsPort(buf);
        if (portNum !== null) { clearTimeout(timer); resolve(portNum); }
      });
      child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Chrome exited early (${String(code)}): ${buf}`)); });
    });

    const pageUrl = findPageWsUrl(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json());
    if (!pageUrl) throw new Error('No CDP page target found');

    ws = new WebSocket(pageUrl);
    await new Promise<void>((res, rej) => {
      ws?.addEventListener('open', () => res(), { once: true });
      ws?.addEventListener('error', (e) => rej(new Error(String(e))), { once: true });
    });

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
      new Promise((resolve, reject) => {
        const id = nextId++; pending.set(id, { resolve, reject });
        ws?.send(JSON.stringify({ id, method, params }));
      });

    await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Log.enable'), send('Network.enable')]);
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url });

    const deadline = Date.now() + SCRIPT_DEFAULTS.NAV_TIMEOUT_MS;
    while (!loadFired && Date.now() < deadline) await sleep(150);
    await sleep(settleMs);

    const evalRec = async (expression: string): Promise<Record<string, unknown>> => {
      const res = await send('Runtime.evaluate', { expression, returnByValue: true });
      const parsed = safeJsonParse(String(res?.result?.value ?? '{}'));
      return isRecord(parsed) ? parsed : {};
    };
    const domRec = await evalRec(`JSON.stringify({ appNonEmpty: Boolean(document.getElementById('app')?.innerHTML.trim()), hasSideNav: Boolean(document.querySelector('sbc-side-nav')), title: document.title })`);
    const dom: SmokeReport['dom'] = {
      appNonEmpty: Boolean(domRec['appNonEmpty']), hasSideNav: Boolean(domRec['hasSideNav']),
      ...(typeof domRec['title'] === 'string' ? { title: domRec['title'] } : {}),
    };

    for (const [width, height] of RESIZE_SEQUENCE) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 640 });
      await sleep(180);
      const chk = await evalRec(BOX_CONTAINMENT_EVAL_EXPRESSION);
      report.layoutChecks.push({
        width: Number(chk['width'] ?? width), height: Number(chk['height'] ?? height),
        layoutMode: typeof chk['layoutMode'] === 'string' ? chk['layoutMode'] : null,
        navChrome: typeof chk['navChrome'] === 'string' ? chk['navChrome'] : null,
        sideNavLayout: typeof chk['sideNavLayout'] === 'string' ? chk['sideNavLayout'] : null,
        horizontalOverflowPx: Number(chk['horizontalOverflowPx'] ?? 0),
        violations: Array.isArray(chk['violations']) ? chk['violations'] : [], ok: Boolean(chk['ok']),
      });
    }

    const insp = await evalRec(LAYOUT_INSPECTOR_EVAL_EXPRESSION);
    const inspectorCheck: LayoutInspectorCheck = {
      present: Boolean(insp['present']), openedFromLabMenu: Boolean(insp['openedFromLabMenu']),
      presetCount: Number(insp['presetCount'] ?? 0), strictUnlocked: Boolean(insp['strictUnlocked']),
      tv720Mode: typeof insp['tv720Mode'] === 'string' ? insp['tv720Mode'] : null,
      tv720Chrome: typeof insp['tv720Chrome'] === 'string' ? insp['tv720Chrome'] : null,
      rotatedMode: typeof insp['rotatedMode'] === 'string' ? insp['rotatedMode'] : null,
      sweepText: String(insp['sweepText'] ?? ''), strictRestored: Boolean(insp['strictRestored']),
      closedOnEscape: Boolean(insp['closedOnEscape']),
    };

    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await sleep(160);
    const t1 = await evalRec(THEME_TOGGLE_EVAL_EXPRESSION);

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await sleep(180);
    const t2 = await evalRec(THEME_RESTORE_EVAL_EXPRESSION);

    const themeCheck: ThemeToggleCheck = {
      present: Boolean(t1['present']), width: Number(t1['width'] ?? 0), height: Number(t1['height'] ?? 0),
      initialTheme: typeof t1['initialTheme'] === 'string' ? t1['initialTheme'] : null,
      toggledTheme: typeof t1['toggledTheme'] === 'string' ? t1['toggledTheme'] : null,
      restoredTheme: typeof t2['restoredTheme'] === 'string' ? t2['restoredTheme'] : null,
      initialBg: String(t1['initialBg'] ?? ''), toggledBg: String(t1['toggledBg'] ?? ''), restoredBg: String(t2['restoredBg'] ?? ''),
      persistedTheme: typeof t1['persistedTheme'] === 'string' ? t1['persistedTheme'] : null,
      desktopLightOverflowPx: Number(t1['desktopLightOverflowPx'] ?? 0), mobileLightOverflowPx: Number(t2['mobileLightOverflowPx'] ?? 0),
    };

    return { ...report, dom, inspectorCheck, themeCheck };
  } finally {
    if (ws && ws.readyState === 1) {
      try { ws.close(); } catch (err: unknown) { console.debug?.('[chromeCdpSmoke] WebSocket close failed:', err instanceof Error ? err.message : String(err)); }
    }
    child.kill('SIGKILL');
    await fs.rm(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => undefined);
  }
};

import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { BOX_CONTAINMENT_EVAL_EXPRESSION, LAYOUT_INSPECTOR_EVAL_EXPRESSION, THEME_RESTORE_EVAL_EXPRESSION, THEME_TOGGLE_EVAL_EXPRESSION, type LayoutInspectorCheck, type ThemeToggleCheck, type ViewportContainmentCheck } from './boxContainmentProbe.ts';

export type { BoxContainmentViolation, LayoutInspectorCheck, ThemeToggleCheck, ViewportContainmentCheck } from './boxContainmentProbe.ts';

/** Narrow Chrome DevTools Protocol message envelope handled during live smoke verification. */
export interface CdpMessage {
  readonly id?: number; readonly method?: string;
  readonly result?: { readonly result?: { readonly value?: unknown } };
  readonly error?: { readonly message?: string }; readonly params?: Record<string, unknown>;
}

/** Aggregated headless Chrome smoke & Display Matrix containment verification report for a live URL. */
export interface SmokeReport {
  readonly consoleErrors: string[]; readonly pageExceptions: string[];
  readonly failedAssets: Array<{ readonly url: string; readonly status?: number; readonly error?: string }>;
  readonly dom: { readonly appNonEmpty?: boolean; readonly hasSideNav?: boolean; readonly title?: string };
  readonly layoutChecks: ViewportContainmentCheck[];
  readonly inspectorCheck?: LayoutInspectorCheck;
  readonly themeCheck?: ThemeToggleCheck;
}

const CHROME_BINS: readonly string[] = [
  process.env['CHROME_PATH'] ?? '', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const RESIZE_SEQUENCE: ReadonlyArray<readonly [number, number]> = [[1280, 800], [768, 1024], [390, 844], [1280, 800], [1480, 900]];

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const asRec = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' ? (v as Record<string, unknown>) : null);

async function findChrome(): Promise<string> {
  for (const bin of CHROME_BINS) { try { await fs.access(bin); return bin; } catch { continue; } }
  throw new Error(`No Chrome executable found in: ${CHROME_BINS.join(', ')}`);
}

function recordCdpEvent(msg: CdpMessage, report: SmokeReport, onLoad: () => void): void {
  const p = msg.params;
  if (msg.method === 'Page.loadEventFired') { onLoad(); return; }
  if (!p) return;

  if (msg.method === 'Runtime.consoleAPICalled' && p['type'] === 'error') {
    const args = Array.isArray(p['args']) ? p['args'] : [];
    report.consoleErrors.push(args.map((a) => String(asRec(a)?.['value'] ?? asRec(a)?.['description'] ?? '')).join(' '));
  } else if (msg.method === 'Log.entryAdded') {
    const entry = asRec(p['entry']);
    if (entry?.['level'] === 'error' && entry['source'] !== 'violation') report.consoleErrors.push(String(entry['text'] || 'Browser log error'));
  } else if (msg.method === 'Runtime.exceptionThrown') {
    const d = asRec(p['exceptionDetails']);
    report.pageExceptions.push(String(asRec(d?.['exception'])?.['description'] || d?.['text'] || 'Uncaught exception'));
  } else if (msg.method === 'Network.responseReceived') {
    const r = asRec(p['response']);
    if (typeof r?.['status'] === 'number' && r['status'] >= 400) report.failedAssets.push({ url: String(r['url'] ?? ''), status: r['status'] });
  } else if (msg.method === 'Network.loadingFailed' && !p['canceled']) {
    report.failedAssets.push({ url: String(p['requestId'] ?? ''), error: String(p['errorText'] || 'loadingFailed') });
  }
}

/** Launches system headless Chrome via CDP and verifies 0 errors, hydrated DOM, and bidirectional box containment. */
export async function runChromeCdpSmoke(url: string, settleMs: number): Promise<SmokeReport> {
  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-live-cdp-'));
  const child = spawn(await findChrome(), [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--no-first-run', '--disable-background-networking', '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let ws: WebSocket | null = null;
  try {
    const port = await new Promise<number>((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => reject(new Error('Timed out waiting for Chrome DevTools port')), 30_000);
      child.stderr.on('data', (chunk: Buffer) => {
        buf += chunk.toString();
        const m = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(buf);
        if (m?.[1]) { clearTimeout(timer); resolve(Number(m[1])); }
      });
      child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Chrome exited early (${String(code)}): ${buf}`)); });
    });

    const targets = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as Array<{ type?: string; webSocketDebuggerUrl?: string }>;
    const pageUrl = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)?.webSocketDebuggerUrl;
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
      const msg = JSON.parse(String(ev.data)) as CdpMessage;
      if (msg.id !== undefined && pending.has(msg.id)) {
        const entry = pending.get(msg.id)!; pending.delete(msg.id);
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

    const deadline = Date.now() + 20_000;
    while (!loadFired && Date.now() < deadline) await sleep(150);
    await sleep(settleMs);

    const evalJson = async <T>(expression: string): Promise<T> =>
      JSON.parse(String((await send('Runtime.evaluate', { expression, returnByValue: true }))?.result?.value ?? '{}')) as T;
    const dom = await evalJson<SmokeReport['dom']>(`JSON.stringify({ appNonEmpty: Boolean(document.getElementById('app')?.innerHTML.trim()), hasSideNav: Boolean(document.querySelector('sbc-side-nav')), title: document.title })`);

    for (const [width, height] of RESIZE_SEQUENCE) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 640 });
      await sleep(180);
      report.layoutChecks.push(await evalJson<ViewportContainmentCheck>(BOX_CONTAINMENT_EVAL_EXPRESSION));
    }

    const inspectorCheck = await evalJson<LayoutInspectorCheck>(LAYOUT_INSPECTOR_EVAL_EXPRESSION);

    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await sleep(160);
    const t1 = await evalJson<ThemeToggleCheck>(THEME_TOGGLE_EVAL_EXPRESSION);

    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await sleep(180);
    const t2 = await evalJson<Partial<ThemeToggleCheck>>(THEME_RESTORE_EVAL_EXPRESSION);

    return { ...report, dom, inspectorCheck, themeCheck: { ...t1, ...t2 } };
  } finally {
    try { ws?.close(); } catch { /* ignore socket close error */ }
    child.kill('SIGKILL');
    await fs.rm(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => undefined);
  }
}

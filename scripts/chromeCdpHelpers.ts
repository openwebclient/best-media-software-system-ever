import fs from 'node:fs/promises';
import { isRecord, safeJsonParse } from '#utils';
import type {
  BoxContainmentViolation,
  LayoutInspectorCheck,
  ThemeToggleCheck,
  ViewportContainmentCheck,
} from './boxContainmentProbe.ts';
import { resolveChromeSmokeDefaults } from './config/index.ts';

export type { BoxContainmentViolation, LayoutInspectorCheck, ThemeToggleCheck, ViewportContainmentCheck };

/** Narrow Chrome DevTools Protocol message envelope handled during live smoke verification. */
export interface CdpMessage {
  readonly id?: number;
  readonly method?: string;
  readonly result?: { readonly result?: { readonly value?: unknown } };
  readonly error?: { readonly message?: string };
  readonly params?: Record<string, unknown>;
}

/** Aggregated headless Chrome smoke & Display Matrix containment verification report for a live URL. */
export interface SmokeReport {
  readonly consoleErrors: string[];
  readonly pageExceptions: string[];
  readonly failedAssets: Array<{ readonly url: string; readonly status?: number; readonly error?: string }>;
  readonly dom: { readonly appNonEmpty?: boolean; readonly hasSideNav?: boolean; readonly title?: string };
  readonly layoutChecks: ViewportContainmentCheck[];
  readonly inspectorCheck?: LayoutInspectorCheck;
  readonly themeCheck?: ThemeToggleCheck;
}

const asRec = (v: unknown): Record<string, unknown> | null => (isRecord(v) ? v : null);

/** Parses a raw Chrome DevTools Protocol WebSocket payload into a typed `CdpMessage`. */
export const parseCdpMessage = (raw: string): CdpMessage => {
  const parsed = safeJsonParse(raw);
  if (!isRecord(parsed)) return {};

  const errObj = asRec(parsed['error']);
  const resObj = asRec(parsed['result']);
  const innerRes = resObj ? asRec(resObj['result']) : null;
  const paramsObj = asRec(parsed['params']);

  return {
    ...(typeof parsed['id'] === 'number' ? { id: parsed['id'] } : {}),
    ...(typeof parsed['method'] === 'string' ? { method: parsed['method'] } : {}),
    ...(resObj ? { result: innerRes ? { result: { value: innerRes['value'] } } : {} } : {}),
    ...(errObj ? { error: { ...(typeof errObj['message'] === 'string' ? { message: errObj['message'] } : {}) } } : {}),
    ...(paramsObj ? { params: paramsObj } : {}),
  };
};

/** Finds the first inspectable `'page'` target's `webSocketDebuggerUrl` from `/json/list`. */
export const findPageWsUrl = (targetsJson: unknown): string | undefined => {
  if (!Array.isArray(targetsJson)) return undefined;
  for (const t of targetsJson) {
    if (isRecord(t) && t['type'] === 'page' && typeof t['webSocketDebuggerUrl'] === 'string') {
      return t['webSocketDebuggerUrl'];
    }
  }
  return undefined;
};

/** Locates the first accessible Chrome/Chromium binary configured for CDP smoke runs. */
export const findChromeBinary = async (): Promise<string> => {
  const { chromeBins } = resolveChromeSmokeDefaults();
  for (const bin of chromeBins) {
    try { await fs.access(bin); return bin; } catch { continue; }
  }
  throw new Error(`No Chrome executable found in: ${chromeBins.join(', ')}`);
};

/** Records a CDP console/log/network/page event into the mutable smoke report. */
export const recordCdpEvent = (msg: CdpMessage, report: SmokeReport, onLoad: () => void): void => {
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
};

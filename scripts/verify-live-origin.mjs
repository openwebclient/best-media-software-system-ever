#!/usr/bin/env node
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const DEFAULT_URL = 'https://openwebclient.github.io/best-media-software-system-ever/';
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

function parseArgs(argv) {
  const get = (flag, fallback) => {
    const idx = argv.indexOf(flag);
    return idx !== -1 && argv[idx + 1] ? argv[idx + 1] : fallback;
  };
  return {
    url: get('--url', DEFAULT_URL).replace(/\/?$/, '/'),
    expectedSha: get('--expected-sha', process.env.GITHUB_SHA || '').trim(),
    attempts: Number(get('--attempts', '12')),
    intervalMs: Number(get('--interval-ms', '5000')),
    settleMs: Number(get('--settle-ms', '2500')),
  };
}

async function findChrome() {
  for (const bin of CHROME_CANDIDATES) {
    try {
      await fs.access(bin);
      return bin;
    } catch {
      continue;
    }
  }
  throw new Error(`No Chrome executable found in: ${CHROME_CANDIDATES.join(', ')}`);
}

async function pollVersionManifest({ url, expectedSha, attempts, intervalMs }) {
  let lastSeen = null;

  for (let i = 1; i <= attempts; i += 1) {
    try {
      const res = await fetch(`${url}version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        lastSeen = json;
        const sha = typeof json?.commitSha === 'string' ? json.commitSha : '';
        if (sha && (!expectedSha || sha === expectedSha || sha.startsWith(expectedSha))) {
          return { attempt: i, manifest: json };
        }
      }
    } catch (err) {
      lastSeen = { error: err instanceof Error ? err.message : String(err) };
    }

    if (i < attempts) await new Promise((r) => setTimeout(r, intervalMs));
  }

  throw new Error(
    `version.json commitSha mismatch after ${attempts} attempts (expected "${expectedSha}", lastSeen=${JSON.stringify(lastSeen)})`,
  );
}

async function runChromeCdpSmoke({ url, settleMs }) {
  const chromeBin = await findChrome();
  const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'bmsse-live-cdp-'));
  const child = spawn(chromeBin, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
    '--no-first-run', '--disable-background-networking',
    '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, 'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let ws = null;
  try {
    const port = await new Promise((resolve, reject) => {
      let buf = '';
      const timer = setTimeout(() => reject(new Error('Timed out waiting for Chrome DevTools port')), 30_000);
      child.stderr.on('data', (chunk) => {
        buf += chunk.toString();
        const m = /DevTools listening on ws:\/\/[^:]+:(\d+)\//.exec(buf);
        if (m?.[1]) { clearTimeout(timer); resolve(Number(m[1])); }
      });
      child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Chrome exited early (${code}): ${buf}`)); });
    });

    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (!pageTarget) throw new Error('No CDP page target found');

    ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });

    let nextId = 1;
    const pending = new Map();
    const consoleErrors = [];
    const pageExceptions = [];
    const failedAssets = [];
    let loadFired = false;

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && pending.has(msg.id)) {
        const { resolve, reject } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
        return;
      }
      if (msg.method === 'Page.loadEventFired') loadFired = true;
      else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
        consoleErrors.push((msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
      } else if (
        msg.method === 'Log.entryAdded' &&
        msg.params?.entry?.level === 'error' &&
        msg.params?.entry?.source !== 'violation'
      ) {
        consoleErrors.push(msg.params.entry.text || 'Browser log error');
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params?.exceptionDetails;
        pageExceptions.push(d?.exception?.description || d?.text || 'Uncaught exception');
      } else if (msg.method === 'Network.responseReceived' && msg.params?.response?.status >= 400) {
        failedAssets.push({ url: msg.params.response.url, status: msg.params.response.status });
      } else if (msg.method === 'Network.loadingFailed' && !msg.params?.canceled) {
        failedAssets.push({ url: msg.params.requestId, error: msg.params.errorText || 'loadingFailed' });
      }
    });

    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

    await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Log.enable'), send('Network.enable')]);
    await send('Page.navigate', { url });

    const deadline = Date.now() + 20_000;
    while (!loadFired && Date.now() < deadline) await new Promise((r) => setTimeout(r, 150));
    await new Promise((r) => setTimeout(r, settleMs));

    const evalRes = await send('Runtime.evaluate', {
      expression: `JSON.stringify({ appNonEmpty: Boolean(document.getElementById('app')?.innerHTML.trim()), hasSideNav: Boolean(document.querySelector('sbc-side-nav')), title: document.title })`,
      returnByValue: true,
    });
    const dom = JSON.parse(String(evalRes?.result?.value || '{}'));

    return { consoleErrors, pageExceptions, failedAssets, dom };
  } finally {
    try { ws?.close(); } catch { /* ignore socket close error */ }
    child.kill('SIGKILL');
    await fs.rm(userDataDir, { recursive: true, force: true });
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const versionCheck = await pollVersionManifest(opts);
  const smoke = await runChromeCdpSmoke(opts);

  const ok =
    smoke.consoleErrors.length === 0 &&
    smoke.pageExceptions.length === 0 &&
    smoke.failedAssets.length === 0 &&
    Boolean(smoke.dom?.appNonEmpty) &&
    Boolean(smoke.dom?.hasSideNav);

  const report = { ok, url: opts.url, versionCheck, ...smoke };
  console.log(JSON.stringify(report, null, 2));
  if (!ok) process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});

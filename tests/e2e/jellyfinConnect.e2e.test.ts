import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { findChromeBinary, findPageWsUrl, parseCdpMessage } from '../../scripts/chromeCdpHelpers.ts';
import { startMockJellyfinServer } from '../helpers/mockJellyfinServer.ts';
import { createLocalEdgeServer } from '../localEdgeServer.ts';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function createCdpClient(wsUrl: string): {
  evalJs: (expr: string) => Promise<unknown>;
  send: (method: string, params?: Record<string, unknown>) => Promise<void>;
  errors: string[];
  close: () => void;
} {
  const ws = new WebSocket(wsUrl);
  const errors: string[] = [];
  const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  let nextId = 1;

  const ready = new Promise<void>((resolve, reject) => {
    ws.addEventListener('open', () => resolve(), { once: true });
    ws.addEventListener('error', () => reject(new Error('CDP WebSocket failed')), { once: true });
  });

  ws.addEventListener('message', (ev) => {
    const msg = parseCdpMessage(String(ev.data));
    if (msg.method === 'Runtime.exceptionThrown') errors.push('Uncaught browser exception');
    if (msg.id !== undefined) {
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.error?.message) p.reject(new Error(msg.error.message));
      else p.resolve(msg.result?.result?.value);
    }
  });

  const sendRaw = async (method: string, params: Record<string, unknown> = {}): Promise<unknown> => {
    await ready;
    const id = nextId;
    nextId += 1;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  };

  return {
    errors,
    send: async (m, p) => { await sendRaw(m, p); },
    evalJs: (expression: string) => sendRaw('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
    close: () => { ws.close(); },
  };
}

async function waitFor<T>(fn: () => Promise<T | false | null | undefined>, label: string, timeoutMs = 10_000, onTimeout?: () => Promise<string>): Promise<T> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      const v = await fn();
      if (v) return v;
    } catch { /* navigation reload may transiently reset execution context */ }
    await new Promise((r) => setTimeout(r, 80));
  }
  const extra = onTimeout ? ` (${await onTimeout().catch(() => 'no-diag')})` : '';
  throw new Error(`Timed out waiting for: ${label}${extra}`);
}

describe('Jellyfin Connect Headless Chromium E2E', () => {
  it('connects to live loopback Jellyfin from Settings modal, loads live rail & playback, persists across reload, and disconnects cleanly', async () => {
    const distDir = path.join(REPO_ROOT, 'dist');
    const edge = createLocalEdgeServer({ stableRoot: distDir });
    const mockJf = await startMockJellyfinServer({ serverName: 'E2E Bridge NAS', expectedPassword: 'demo' });
    const userDataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'oc-e2e-jf-'));

    await new Promise<void>((resolve) => edge.listen(0, '127.0.0.1', () => resolve()));
    const addr = edge.address();
    if (!addr || typeof addr === 'string') throw new Error('Expected numeric edge address');
    const origin = `http://127.0.0.1:${addr.port}`;

    const chrome = spawn(await findChromeBinary(), [
      '--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`, '--window-size=1440,900', `${origin}/settings`,
    ], { stdio: ['ignore', 'ignore', 'pipe'] });

    let cdp: ReturnType<typeof createCdpClient> | null = null;
    try {
      const debugPort = await new Promise<number>((resolve, reject) => {
        let stderr = '';
        const timer = setTimeout(() => reject(new Error(`Chrome DevTools timeout: ${stderr}`)), 10_000);
        chrome.stderr.on('data', (chunk: Buffer) => {
          stderr += chunk.toString('utf8');
          const m = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(stderr);
          if (m?.[1]) { clearTimeout(timer); resolve(Number(m[1])); }
        });
      });

      const pageWs = await waitFor(async () => {
        const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
        return findPageWsUrl(await res.json());
      }, 'Chrome page WS');

      cdp = createCdpClient(pageWs);
      await cdp.send('Runtime.enable');
      await cdp.send('Page.enable');

      await waitFor(() => cdp!.evalJs(`Boolean(document.querySelector('[data-action="open-jellyfin-connect"]'))`), 'Settings Connect button');
      await cdp.evalJs(`document.querySelector('[data-action="open-jellyfin-connect"]').click()`);

      await waitFor(() => cdp!.evalJs(`Boolean(document.querySelector('sbc-step-flow-modal')?.shadowRoot?.querySelector('[name="serverUrl"]'))`), 'Lazy StepFlow modal');
      for (const sel of ['[name="serverUrl"]', '.dialog[role="dialog"]']) {
        const stillOpen = await cdp.evalJs(`(() => {
          const sr = document.querySelector('sbc-step-flow-modal')?.shadowRoot;
          sr?.querySelector(${JSON.stringify(sel)})?.click();
          return Boolean(document.querySelector('sbc-step-flow-modal[open]'));
        })()`);
        assert.equal(stillOpen, true, `Expected StepFlow modal to stay open after clicking ${sel}`);
      }

      // Step 1: Probe server
      await cdp.evalJs(`(() => {
        const sr = document.querySelector('sbc-step-flow-modal').shadowRoot;
        sr.querySelector('[name="serverUrl"]').value = ${JSON.stringify(mockJf.baseUrl)};
        sr.querySelector('button[type="submit"]').click();
      })()`);

      // Step 2: Select authentication method
      await waitFor(() => cdp!.evalJs(`Boolean(document.querySelector('sbc-step-flow-modal')?.shadowRoot?.querySelector('select[name="method"]'))`), 'Step 2 method selector');
      await cdp.evalJs(`(() => {
        const sr = document.querySelector('sbc-step-flow-modal').shadowRoot;
        sr.querySelector('select[name="method"]').value = 'password';
        sr.querySelector('button[type="submit"]').click();
      })()`);

      // Step 3: Sign in with username & password
      await waitFor(() => cdp!.evalJs(`Boolean(document.querySelector('sbc-step-flow-modal')?.shadowRoot?.querySelector('input[name="username"]'))`), 'Step 3 credentials');
      await cdp.evalJs(`(() => {
        const sr = document.querySelector('sbc-step-flow-modal').shadowRoot;
        sr.querySelector('input[name="username"]').value = 'alex';
        sr.querySelector('input[name="password"]').value = 'demo';
        sr.querySelector('button[type="submit"]').click();
      })()`);

      const deepText = `(function t(n){let s='';if(n.nodeType===3)return n.textContent||'';if(n.shadowRoot)s+=t(n.shadowRoot);for(const c of n.childNodes||[])s+=' '+t(c);return s;})(document.body)`;
      await waitFor(
        () => cdp!.evalJs(`location.pathname === '/' && ${deepText}.includes('OpenClient Horizon')`),
        'Live home rail render',
      );
      const persisted = String(await cdp.evalJs(`localStorage.getItem('openclient:jellyfin-connection')`) ?? '');
      assert.ok(persisted.includes('tok-wire-pw') && persisted.includes(mockJf.baseUrl));

      // Verify top-right avatar opens <sbc-account-menu> instead of hard-navigating to /profiles
      await cdp.evalJs(`document.querySelector('sbc-side-nav')?.shadowRoot?.querySelector('[data-profile-path]')?.click()`);
      await waitFor(() => cdp!.evalJs(`Boolean(document.querySelector('sbc-account-menu[open]'))`), 'Account menu popover open');
      assert.equal(await cdp.evalJs(`location.pathname`), '/', 'Avatar click should open <sbc-account-menu> without navigating away');

      // Verify playback route hydrates and resolves stream URL with api_key
      await cdp.evalJs(`history.pushState({}, '', '/player/jf-item-1'); window.dispatchEvent(new PopStateEvent('popstate'));`);
      await waitFor(
        async () => Boolean(await cdp!.evalJs(`location.pathname === '/player/jf-item-1' && Boolean(document.querySelector('sbc-video-player'))`)) && mockJf.requests.some((r) => r.includes('/Items/jf-item-1/PlaybackInfo')),
        'Player view',
        15_000,
      );

      // Full page reload from / must auto-hydrate from localStorage without re-signing in
      await cdp.send('Page.navigate', { url: `${origin}/` });
      await new Promise((r) => setTimeout(r, 150));
      await cdp.send('Page.reload', { ignoreCache: true });
      await waitFor(
        () => cdp!.evalJs(`Boolean(document.body) && ${deepText}.includes('OpenClient Horizon')`),
        'Reload persistence',
        12_000,
        async () => String(await cdp!.evalJs(`JSON.stringify({ path: location.pathname, jf: localStorage.getItem('openclient:jellyfin-connection'), text: (${deepText}).slice(0, 200) })`)),
      );

      // Disconnect restores offline mode cleanly
      await cdp.evalJs(`history.pushState({}, '', '/settings'); window.dispatchEvent(new PopStateEvent('popstate'));`);
      await waitFor(() => cdp!.evalJs(`Boolean(document.querySelector('[data-action="disconnect-jellyfin"]'))`), 'Disconnect button on Settings');
      await cdp.evalJs(`document.querySelector('[data-action="disconnect-jellyfin"]').click()`);

      await waitFor(() => cdp!.evalJs(`!JSON.parse(localStorage.getItem('openclient:jellyfin-connection') || '{}').activeServerUrl`), 'Disconnect cleared active server');
      await waitFor(() => cdp!.evalJs(`Boolean(document.querySelector('[data-action="open-jellyfin-connect"]'))`), 'Settings Connect button after disconnect');
      await cdp.evalJs(`document.querySelector('[data-action="open-jellyfin-connect"]').click()`);
      await waitFor(() => cdp!.evalJs(`Boolean(document.querySelector('sbc-step-flow-modal[open]')?.shadowRoot?.querySelector('.backdrop'))`), 'StepFlow modal reopened');
      await cdp.evalJs(`document.querySelector('sbc-step-flow-modal').shadowRoot.querySelector('.backdrop').click()`);
      const dismissedByBackdrop = await cdp.evalJs(`!document.querySelector('sbc-step-flow-modal')?.hasAttribute('open')`);
      assert.equal(dismissedByBackdrop, true, 'Clicking the modal backdrop directly should dismiss the dialog');
      assert.deepEqual(cdp.errors, []);
    } finally {
      cdp?.close();
      chrome.kill('SIGKILL');
      if (chrome.exitCode === null && chrome.signalCode === null) {
        await new Promise<void>((resolve) => chrome.once('exit', () => resolve()));
      }
      await mockJf.close();
      await new Promise<void>((resolve) => edge.close(() => resolve()));
      await fs.rm(userDataDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    }
  });
});

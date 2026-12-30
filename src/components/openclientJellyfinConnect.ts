import { createJellyfinBackendAdapter } from '@openwebclient/backend-jellyfin';
import { BaseElement, emitComponentEvent, escapeHtml, readElementValue } from '@openwebclient/ui-kit';
import {
  JELLYFIN_CONNECTION_STEPS, jellyfinConnectionStore, normalizeJellyfinServerUrl,
  probeJellyfinServer, resolveJellyfinConnectionStep, sanitizeJellyfinDiagnostic,
  type JellyfinConnectionStep, type JellyfinConnectionStore, type JellyfinInlineErrorCode,
  type JellyfinServerProbeResult,
} from '../shared/state/index.ts';

/** Custom Element tag name for the lazy-loaded Jellyfin connection dialog/panel. */
export const OPENCLIENT_JELLYFIN_CONNECT_TAG = 'openclient-jellyfin-connect';

const bt = (op: string, l: string, a = false) => `<button${a ? ' class="jf-a"' : ''} data-op="${op}">${l}</button>`;
const fld = (l: string, n: string, t = '', v = '') => `<label>${l}<input name="${n}"${t ? ` type="${t}"` : ''} value="${escapeHtml(v)}"></label>`;
const row = (s: string, sb = false) => `<div class="jf-r${sb ? ' jf-sb' : ''}">${s}</div>`;

const mountConnect = (el: OpenClientJellyfinConnect, sig: AbortSignal | undefined, reg: (fn: () => void) => void): void => {
  const store = el.connectionStore ?? jellyfinConnectionStore, modal = Boolean(el.modal || el.hasAttribute?.('modal'));
  const fOpt = el.fetchImpl !== undefined ? { fetchImpl: el.fetchImpl } : {};

  let url = '', pw = true, user = '', pass = '', busy = false, status = '', tone = '';
  let step: JellyfinConnectionStep = resolveJellyfinConnectionStep(store.getRedactedSummary()), code: JellyfinInlineErrorCode | '' = '';
  let probe: JellyfinServerProbeResult | null = null, qc: { code: string; secret: string; url: string } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const stop = () => { if (timer !== null) { clearTimeout(timer); timer = null; } };
  const fire = (n: string, d: Record<string, unknown> = {}) => emitComponentEvent(el, `jellyfin-connect-${n}`, d);
  const jf = (u: string) => createJellyfinBackendAdapter({ serverUrl: u, ...fOpt });
  const q = (n: string) => readElementValue(el.querySelector?.(`[name=${n}]`));

  const sync = () => {
    if (el.querySelector?.('[name=serverUrl]')) url = q('serverUrl');
    if (el.querySelector?.('[name=username]')) user = q('username');
    const pVal = q('password');
    if (pVal) pass = pVal;
  };

  const draw = () => {
    const sum = store.getRedactedSummary(), e = escapeHtml;
    const svs = store.listSavedServers().map((x) => { const su = e(x.serverUrl); return row(`<b>${e(x.serverName)}</b><span>${bt(`s${su}`, x.serverUrl === sum.serverUrl ? 'Active' : 'Switch')}${bt(`r${su}`, 'Remove')}</span>`, true); }).join('');
    const auth = pw ? `<form>${fld('Username', 'username', '', user)}${fld('Password', 'password', 'password', pass)}<button class="jf-a"${busy ? ' disabled' : ''}>Sign In</button></form>` : `${row(`${bt('q', 'Generate Code', true)}${qc ? bt('p', 'Verify') : ''}`)}${qc ? `<div class="jf-k">${e(qc.code)}</div>` : ''}`;

    const steps = `<div class="jf-steps" data-connection-step="${step}">${JELLYFIN_CONNECTION_STEPS.map((s) => `<span${s === step ? ' aria-current="step"' : ''}>${s}</span>`).join(' &rarr; ')}</div>`;
    const hdr = `<b>Jellyfin</b><span>${sum.connected ? `${e(sum.serverName ?? '')} (${e(sum.username || 'User')}) ${bt('d', 'Disconnect')}` : 'Offline'}${modal ? ` ${bt('c', 'Close')}` : ''}</span>`;
    const ban = status ? `<div role="${code ? 'alert' : 'status'}" class="${tone}"${code ? ` data-error-code="${code}"` : ''}>${e(status)}${status.includes('Mixed') ? bt('l', 'Bridge') : ''}</div>` : '';
    const body = `<section class="jf-c" role="${modal ? 'dialog' : 'region'}">${row(hdr, true)}${steps}${svs}${fld('Server URL', 'serverUrl', 'url', url)}${row(bt('t', 'Test'))}${row(`${bt('mp', 'Password', pw)}${bt('mq', 'Quick Connect', !pw)}`)}${auth}${ban}</section>`;
    el.innerHTML = modal ? `<div class="jf-bd" data-op="b">${body}</div>` : body;
  };

  const say = (m: unknown, t = 'jf-err', b = false, ns?: JellyfinConnectionStep, ec: JellyfinInlineErrorCode | '' = '') => {
    busy = b;
    if (ns) step = ns;
    code = ec;

    const raw = sanitizeJellyfinDiagnostic(m instanceof Error ? m.message : String(m));
    status = ec ? `[${ec}] ${raw}` : raw;
    tone = t;
    draw();
  };

  const finish = (u: string, res: { user?: { id?: string | null; name?: string | null } | null; accessToken?: string | null }, fb: string) => {
    stop(); qc = null; pass = '';
    const saved = store.setConnection({ serverUrl: u, serverName: probe?.serverName || u, userId: res.user?.id ?? null, username: res.user?.name || fb, accessToken: res.accessToken ?? null, ...(probe?.version ? { serverVersion: probe.version } : {}) });
    say(`Connected: ${saved.serverName}`, 'jf-ok', false, 'Signed In'); fire('complete', { connection: saved });
  };

  const withServer = async (fn: (u: string, p: JellyfinServerProbeResult) => Promise<void>, force = false) => {
    sync();
    try { url = normalizeJellyfinServerUrl(url.trim()); } catch (e: unknown) { return say(e, 'jf-err', false, 'Disconnected', 'ERR-NET-001'); }
    say('...', '', true, 'Probing');
    try {
      const p = !force && probe?.ok && probe.serverUrl === url ? probe : (probe = await probeJellyfinServer(url, { ...fOpt, pageProtocol: el.pageProtocol }));
      if (!p.ok) return say(p.message, 'jf-err', false, 'Disconnected', 'ERR-NET-001');
      step = 'Connected'; await fn(url, p);
    } catch (e: unknown) { say(e, 'jf-err', false, step === 'Authenticating' ? 'Connected' : 'Disconnected', step === 'Authenticating' ? 'ERR-AUTH-001' : 'ERR-NET-001'); }
  };

  const sched = () => { timer = setTimeout(() => void pollQc(), 2500); };
  const pollQc = async () => {
    const c = qc; if (!c) return;
    try { const r = await jf(c.url).auth.pollQuickConnect(c.secret); if (!r.authenticated) { draw(); sched(); return; } finish(c.url, r, 'QC'); }
    catch (e: unknown) { stop(); say(e, 'jf-err', false, 'Connected', 'ERR-AUTH-001'); }
  };

  url = (store.getConnection() ?? store.listSavedServers()[0])?.serverUrl ?? '';
  reg(stop); reg(store.subscribe(() => { step = resolveJellyfinConnectionStep(store.getRedactedSummary()); draw(); }));

  const on = (ev: string, fn: (e: Event) => void) => el.addEventListener?.(ev, fn, sig ? { signal: sig } : undefined);
  on('submit', (ev) => {
    ev.preventDefault(); sync(); user = user.trim();
    if (!user) return say('Enter username', 'jf-err', false, probe?.ok ? 'Connected' : 'Disconnected', 'ERR-AUTH-001');
    void withServer(async (u) => {
      say('...', '', true, 'Authenticating');
      try { finish(u, await jf(u).auth.signInWithPassword({ username: user, password: pass }), user); }
      catch (e: unknown) { say(e, 'jf-err', false, 'Connected', 'ERR-AUTH-001'); }
    });
  });

  on('click', (ev) => {
    const t = typeof Element < 'u' && ev.target instanceof Element ? ev.target : null, hit = t?.closest('[data-op]'), op = hit?.getAttribute('data-op');
    if (!op || (op === 'b' && hit !== t)) return;
    sync();

    if (op === 't') void withServer(async (_u, p) => say(p.message, 'jf-ok', false, 'Connected'), true);
    else if (op === 'q') { stop(); void withServer(async (u) => { say('...', '', true, 'Authenticating'); const r = await jf(u).auth.initiateQuickConnect(); qc = { code: r.code, secret: r.secret, url: u }; say(`Code ${r.code}`, '', false, 'Authenticating'); sched(); }); }
    else if (op === 'p') void pollQc();
    else if (op === 'c' || op === 'b') { fire('close'); if (modal) el.remove?.(); }
    else if (op === 'l') { url = 'http://127.0.0.1:8787'; say('', '', false, 'Disconnected'); }
    else if (op === 'd') { stop(); store.disconnect(); say('Offline', '', false, 'Disconnected'); fire('disconnect'); }
    else if (op[0] === 'm') { pw = op !== 'mq'; draw(); }
    else if (op[0] === 's') { const r = store.switchServer(op.slice(1)); if (r) { url = r.serverUrl; r.accessToken ? fire('complete', { connection: r }) : say(r.serverName, '', false, 'Connected'); } }
    else if (op[0] === 'r' && store.removeServer(op.slice(1))) fire('disconnect');
  });
  draw();
};

/** Interactive Zero-Framework Jellyfin Bridge Connection & QuickConnect Custom Element. */
export class OpenClientJellyfinConnect extends BaseElement {
  connectionStore?: JellyfinConnectionStore | null;
  modal = false;
  fetchImpl?: typeof fetch | null;
  pageProtocol?: string;
  connectedCallback(): void { mountConnect(this, this.getCleanupSignal(), (fn) => this.registerCleanup(fn)); }
}

/** Registers `<openclient-jellyfin-connect>` lazily when `customElements` is available. */
export const registerJellyfinConnectElement = (): string => {
  if (typeof customElements < 'u' && !customElements.get(OPENCLIENT_JELLYFIN_CONNECT_TAG)) customElements.define(OPENCLIENT_JELLYFIN_CONNECT_TAG, OpenClientJellyfinConnect);
  return OPENCLIENT_JELLYFIN_CONNECT_TAG;
};

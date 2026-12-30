import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  OPENCLIENT_JELLYFIN_CONNECT_TAG,
  OpenClientJellyfinConnect,
  registerJellyfinConnectElement,
} from '../openclientJellyfinConnect.ts';
import { createJellyfinConnectionStore } from '../../shared/state/jellyfinConnectionStore.ts';

class MockDomNode {
  attrs = new Map<string, string>();
  value = '';
  parentNodeRef: MockDomNode | null = null;
  readonly op?: string | undefined;
  constructor(op?: string) {
    this.op = op;
    if (op !== undefined) this.attrs.set('data-op', op);
  }
  getAttribute(name: string): string | null { return this.attrs.get(name) ?? null; }
  closest(sel: string): MockDomNode | null {
    if (sel === '[data-op]') return this.attrs.has('data-op') ? this : this.parentNodeRef;
    return null;
  }
}

function createHost(): {
  el: OpenClientJellyfinConnect;
  values: Map<string, string>;
  events: Array<{ type: string; detail: unknown }>;
  removed: boolean;
  trigger: (type: string, target?: MockDomNode) => void;
} {
  const el = new OpenClientJellyfinConnect();
  const listeners = new Map<string, Set<EventListener>>();
  const values = new Map<string, string>();
  const events: Array<{ type: string; detail: unknown }> = [];
  const host = {
    el,
    values,
    events,
    removed: false,
    trigger(type: string, target?: MockDomNode): void {
      const ev = new Event(type, { cancelable: true });
      Object.defineProperty(ev, 'target', { value: target ?? null });
      for (const fn of listeners.get(type) ?? []) fn(ev);
    },
  };

  let html = '';
  Object.defineProperty(el, 'innerHTML', {
    get: (): string => html,
    set: (next: string): void => { html = next; values.delete('password'); },
    configurable: true,
  });

  Object.assign(el, {
    hasAttribute(name: string): boolean { return name === 'modal' && el.modal; },
    remove(): void { host.removed = true; },
    querySelector(sel: string): { value: string; getAttribute: () => null } | null {
      const m = /\[name=([^\]]+)\]/.exec(sel);
      if (!m?.[1]) return null;
      return { value: values.get(m[1]) ?? '', getAttribute: () => null };
    },
    addEventListener(type: string, fn: EventListener | null, opts?: AddEventListenerOptions): void {
      if (!fn) return;
      let set = listeners.get(type);
      if (!set) { set = new Set(); listeners.set(type, set); }
      set.add(fn);
      opts?.signal?.addEventListener('abort', () => { set?.delete(fn); }, { once: true });
    },
    dispatchEvent(ev: Event): boolean {
      events.push({ type: ev.type, detail: Reflect.get(ev, 'detail') });
      for (const fn of listeners.get(ev.type) ?? []) fn(ev);
      return true;
    },
  });

  return host;
}

function createMemoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
}

async function flush(): Promise<void> {
  await new Promise((r) => setTimeout(r, 15));
}

describe('OpenClientJellyfinConnect', () => {
  it('registers <openclient-jellyfin-connect> idempotently when customElements exists', () => {
    const prev = Reflect.get(globalThis, 'customElements');
    const defs = new Map<string, CustomElementConstructor>();
    Reflect.set(globalThis, 'customElements', {
      get: (n: string) => defs.get(n),
      define: (n: string, ctor: CustomElementConstructor) => { defs.set(n, ctor); },
    });
    try {
      assert.equal(registerJellyfinConnectElement(), OPENCLIENT_JELLYFIN_CONNECT_TAG);
      assert.equal(registerJellyfinConnectElement(), OPENCLIENT_JELLYFIN_CONNECT_TAG);
      assert.equal(defs.size, 1);
      assert.equal(defs.get(OPENCLIENT_JELLYFIN_CONNECT_TAG), OpenClientJellyfinConnect);
    } finally {
      Reflect.set(globalThis, 'customElements', prev);
    }
  });

  it('probes servers, authenticates via Password and Quick Connect, switches/removes servers, and closes modal', async () => {
    const prevElem = Reflect.get(globalThis, 'Element');
    Reflect.set(globalThis, 'Element', MockDomNode);
    try {
      let qcPollCount = 0;
      const store = createJellyfinConnectionStore({ storage: createMemoryStorage(), storageKey: 'test:ui' });
      const host = createHost();
      const { el } = host;
      el.connectionStore = store;
      el.modal = true;
      el.pageProtocol = 'https:';
      el.fetchImpl = async (input, init) => {
        const u = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (u.endsWith('/System/Info/Public')) {
          return Response.json({ ServerName: 'Home NAS', Version: '10.10.7' });
        }
        if (u.endsWith('/Users/AuthenticateByName')) {
          const creds: unknown = JSON.parse(String(init?.body ?? '{}'));
          const uName = creds && typeof creds === 'object' ? Reflect.get(creds, 'Username') : null;
          const pw = creds && typeof creds === 'object' ? Reflect.get(creds, 'Pw') : null;
          if (uName !== 'brad' || pw !== 'pw-123') return Response.json({ error: 'Unauthorized' }, { status: 401 });
          return Response.json({ AccessToken: 'tok-pw-1', User: { Id: 'u-1', Name: 'brad' } });
        }
        if (u.endsWith('/QuickConnect/Initiate')) {
          return Response.json({ Code: '842915', Secret: 'sec-1', Authenticated: false });
        }
        if (u.includes('/QuickConnect/Connect')) {
          qcPollCount += 1;
          return Response.json({ Authenticated: qcPollCount >= 2, Secret: 'sec-1' });
        }
        if (u.endsWith('/Users/AuthenticateWithQuickConnect')) {
          return Response.json({ AccessToken: 'tok-qc-2', User: { Id: 'u-2', Name: 'tv' } });
        }
        return Response.json({}, { status: 404 });
      };

      el.connectedCallback();
      assert.ok(el.innerHTML.includes('role="dialog"'));

      // Mixed content failure when pageProtocol is https: and URL is remote http:
      host.values.set('serverUrl', 'http://remote.example.invalid:8096');
      host.trigger('click', new MockDomNode('t'));
      await flush();
      assert.ok(el.innerHTML.includes('Mixed Content'));
      assert.ok(el.innerHTML.includes('npx @openwebclient/middleware'));
      assert.ok(el.innerHTML.includes('data-op="l"'));

      host.trigger('click', new MockDomNode('l'));
      assert.ok(el.innerHTML.includes('http://127.0.0.1:8787'));

      // Valid HTTPS probe succeeds
      host.values.set('serverUrl', 'https://nas.example.invalid');
      host.trigger('click', new MockDomNode('t'));
      await flush();
      assert.ok(el.innerHTML.includes('Home NAS v10.10.7'));

      // Empty username fails, then password sign-in succeeds
      host.values.set('username', '  ');
      host.trigger('submit');
      assert.ok(el.innerHTML.includes('Enter username'));

      host.values.set('username', 'brad');
      host.values.set('password', 'pw-123');
      host.trigger('submit');
      await flush();
      assert.equal(store.getConnection()?.accessToken, 'tok-pw-1');
      assert.ok(host.events.some((e) => e.type === 'jellyfin-connect-complete'));

      // Switch to Quick Connect tab, generate 6-char code, verify polling completes
      host.trigger('click', new MockDomNode('mq'));
      assert.ok(el.innerHTML.includes('Generate Code'));

      host.values.set('serverUrl', 'https://alt.example.invalid');
      host.trigger('click', new MockDomNode('q'));
      await flush();
      assert.ok(el.innerHTML.includes('842915'));

      host.trigger('click', new MockDomNode('p'));
      await flush();
      host.trigger('click', new MockDomNode('p'));
      await flush();
      assert.equal(store.getConnection()?.serverUrl, 'https://alt.example.invalid');
      assert.equal(store.getConnection()?.accessToken, 'tok-qc-2');

      // Switch back to saved server, disconnect, remove, and close modal
      host.trigger('click', new MockDomNode('shttps://nas.example.invalid'));
      assert.equal(store.getConnection()?.serverUrl, 'https://nas.example.invalid');

      host.trigger('click', new MockDomNode('d'));
      assert.equal(store.getConnection(), null);
      assert.ok(host.events.some((e) => e.type === 'jellyfin-connect-disconnect'));

      host.trigger('click', new MockDomNode('shttps://nas.example.invalid'));
      host.trigger('click', new MockDomNode('rhttps://nas.example.invalid'));
      assert.equal(store.getConnection(), null);

      const backdrop = new MockDomNode('b');
      const innerInput = new MockDomNode();
      innerInput.parentNodeRef = backdrop;
      host.trigger('click', innerInput);
      assert.equal(host.removed, false, 'Clicking an inner modal element must not close via backdrop');

      host.trigger('click', backdrop);
      assert.equal(host.removed, true);
      host.removed = false;
      host.trigger('click', new MockDomNode('c'));
      assert.equal(host.removed, true);
      assert.ok(host.events.some((e) => e.type === 'jellyfin-connect-close'));

      el.disconnectedCallback();
    } finally {
      Reflect.set(globalThis, 'Element', prevElem);
    }
  });

  it('tracks stepped connection status, surfaces ERR-NET-001 / ERR-AUTH-001 inline, and preserves inputs on error', async () => {
    const prevElem = Reflect.get(globalThis, 'Element');
    Reflect.set(globalThis, 'Element', MockDomNode);
    try {
      const store = createJellyfinConnectionStore({ storage: createMemoryStorage(), storageKey: 'test:stepped' });
      const host = createHost();
      const { el } = host;
      el.connectionStore = store;
      el.pageProtocol = 'https:';
      let failAuth = true;
      el.fetchImpl = async (input) => {
        const u = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (u.includes('offline.example.invalid')) throw new Error('ECONNREFUSED');
        if (u.endsWith('/System/Info/Public')) return Response.json({ ServerName: 'LiveBox', Version: '10.9.11' });
        if (u.endsWith('/Users/AuthenticateByName') && failAuth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
        return Response.json({ AccessToken: 'tok-ok', User: { Id: 'u1', Name: 'alice' } });
      };

      el.connectedCallback();
      assert.ok(el.innerHTML.includes('data-connection-step="Disconnected"'));

      host.values.set('serverUrl', 'https://offline.example.invalid');
      host.values.set('username', 'alice');
      host.values.set('password', 'secret-draft');
      host.trigger('click', new MockDomNode('t'));
      await flush();
      assert.ok(el.innerHTML.includes('data-error-code="ERR-NET-001"'));
      assert.ok(el.innerHTML.includes('value="https://offline.example.invalid"'));
      assert.ok(el.innerHTML.includes('value="alice"'));
      assert.ok(el.innerHTML.includes('value="secret-draft"'));

      host.values.set('serverUrl', 'https://live.example.invalid');
      host.trigger('submit');
      await flush();
      assert.ok(el.innerHTML.includes('data-connection-step="Connected"'));
      assert.ok(el.innerHTML.includes('data-error-code="ERR-AUTH-001"'));
      assert.ok(el.innerHTML.includes('value="alice"'));
      assert.ok(el.innerHTML.includes('value="secret-draft"'));

      failAuth = false;
      host.trigger('submit');
      await flush();
      assert.ok(el.innerHTML.includes('data-connection-step="Signed In"'));

      el.disconnectedCallback();
    } finally {
      Reflect.set(globalThis, 'Element', prevElem);
    }
  });
});

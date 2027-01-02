import assert from 'node:assert/strict';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-mock';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture, isRecord } from '#test-fixtures';
import type { ComposerApp } from '#types';

export interface MockDomNode extends Record<string, unknown> {
  tagName: string;
  attrs: Map<string, string>;
  setAttribute(k: string, v: string): void;
  getAttribute(k: string): string | null;
}

export function isHtmlHost(v: unknown): v is HTMLElement {
  return isRecord(v) && typeof v['appendChild'] === 'function';
}

export async function createRouteTestHarness(flavor: 'jellyfin' | 'ott' = 'jellyfin'): Promise<{
  app: ComposerApp;
  viewHost: HTMLElement;
  created: MockDomNode[];
  clickHandlers: Map<MockDomNode, EventListener>;
  runWithDocument<T>(fn: () => T | Promise<T>): Promise<T>;
}> {
  const app = createMediaApp({
    targetConfig: createTargetConfigFixture(),
    backend: createInMemoryBackendAdapter({ flavor }),
    runtimeGlobal: { location: { protocol: 'https:', pathname: '/' } },
  });
  await app.boot();

  const created: MockDomNode[] = [];
  const clickHandlers = new Map<MockDomNode, EventListener>();
  const hostUnknown: unknown = {
    innerHTML: '',
    contains: (n: unknown) => created.some((c) => c === n),
    appendChild: (el: MockDomNode) => { created.push(el); return el; },
    setAttribute() {},
    getAttribute: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  assert.ok(isHtmlHost(hostUnknown));

  const runWithDocument = async <T>(fn: () => T | Promise<T>): Promise<T> => {
    const prevDoc = globalThis.document;
    Reflect.set(globalThis, 'document', {
      createElement: (tag: string) => {
        const attrs = new Map<string, string>();
        const node: MockDomNode = {
          tagName: tag.toUpperCase(),
          attrs,
          innerHTML: '',
          setAttribute(k: string, v: string) { attrs.set(k, v); },
          removeAttribute(k: string) { attrs.delete(k); },
          getAttribute(k: string) { return attrs.get(k) ?? null; },
          querySelector() { return null; },
          querySelectorAll() { return []; },
          addEventListener(ev: string, listener: EventListener) {
            if (ev === 'click') clickHandlers.set(node, listener);
          },
          loadMedia: async () => {},
          appendChild(c: unknown) { return c; },
        };
        return node;
      },
    });
    try {
      return await fn();
    } finally {
      Reflect.set(globalThis, 'document', prevDoc);
    }
  };

  return { app, viewHost: hostUnknown, created, clickHandlers, runWithDocument };
}

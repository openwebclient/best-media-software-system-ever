import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInMemoryBackendAdapter } from '@openwebclient/backend-contract';
import type { SbcDevToolsOverlay } from '@openwebclient/ui-chrome/devtools';
import { createMediaApp } from '#app/createMediaApp';
import { createTargetConfigFixture, isRecord } from '#test-fixtures';
import { mountDevToolsAndAutomation } from '../mountDevToolsAndAutomation.ts';

interface AutomationBridgeHandle {
  getRoute(): string;
  getPlaybackMetrics(): { status: string };
  getFeatureFlags(): Record<string, unknown>;
  getFocusedId(): string | null;
  dispatchRemoteKey(key: string, keyCode: number): void;
}

function isHtmlElement(v: unknown): v is HTMLElement {
  return isRecord(v) && typeof v['tagName'] === 'string';
}

function isSbcOverlay(v: unknown): v is SbcDevToolsOverlay {
  return v instanceof EventTarget && isRecord(v) && 'open' in v && 'snapshot' in v;
}

function isAutomationBridge(v: unknown): v is AutomationBridgeHandle {
  return isRecord(v) && typeof v['getRoute'] === 'function';
}

describe('mountDevToolsAndAutomation', () => {
  it('should sync overlay snapshot, cap recentEvents at 20, toggle flags/open, and uninstall automation bridge cleanly', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();

    const overlayEl: unknown = Object.assign(new EventTarget(), { open: false, snapshot: null });
    assert.ok(isSbcOverlay(overlayEl));
    const host: unknown = Object.assign(new EventTarget(), { tagName: 'DIV', appendChild: () => overlayEl, ownerDocument: null });
    assert.ok(isHtmlElement(host));

    const switched: string[] = [];
    const ctrl = mountDevToolsAndAutomation(app, host, {
      overlayEl,
      onSelectBackend: (flavor) => switched.push(flavor),
    });

    assert.equal(ctrl.isOpen(), false);
    ctrl.toggle();
    assert.equal(ctrl.isOpen(), true);
    ctrl.close();
    assert.equal(ctrl.isOpen(), false);

    for (let i = 0; i < 25; i += 1) app.eventBus.emit('test:ping', { seq: i });
    assert.equal(overlayEl.snapshot?.recentEvents?.length, 20);

    host.dispatchEvent(new CustomEvent('sbc-devtools-flag-toggle', { detail: { key: 'skipIntro', value: false } }));
    assert.equal(app.featureFlags.getAll()['skipIntro'], false);

    host.dispatchEvent(new CustomEvent('sbc-devtools-source-change', { detail: { flavor: 'ott' } }));
    assert.deepEqual(switched, ['ott']);

    const rawBridge = Reflect.get(globalThis, '__OPENCLIENT_AUTOMATION__');
    assert.ok(isAutomationBridge(rawBridge));
    assert.equal(rawBridge.getRoute(), '/');
    assert.equal(typeof rawBridge.getPlaybackMetrics().status, 'string');
    assert.equal(rawBridge.getFeatureFlags()['skipIntro'], false);
    assert.equal(rawBridge.getFocusedId(), app.inputManager.getFocusedId());
    rawBridge.dispatchRemoteKey('ArrowRight', 39);

    ctrl.teardown();
    assert.equal(Reflect.get(globalThis, '__OPENCLIENT_AUTOMATION__'), undefined);
  });

  it('should omit backendOptions in DevTools snapshot when onSelectBackend is not provided', async () => {
    const app = createMediaApp({ targetConfig: createTargetConfigFixture(), backend: createInMemoryBackendAdapter({ flavor: 'jellyfin' }) });
    await app.boot();

    const overlayEl: unknown = Object.assign(new EventTarget(), { open: false, snapshot: null });
    assert.ok(isSbcOverlay(overlayEl));
    const host: unknown = Object.assign(new EventTarget(), { tagName: 'DIV', appendChild: () => overlayEl, ownerDocument: null });
    assert.ok(isHtmlElement(host));

    const ctrl = mountDevToolsAndAutomation(app, host, { overlayEl });
    assert.equal(overlayEl.snapshot?.backendOptions, undefined);
    ctrl.teardown();
  });
});

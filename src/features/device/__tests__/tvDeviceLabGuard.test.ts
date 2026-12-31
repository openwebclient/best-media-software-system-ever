import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEFAULT_TIZEN_MEDIA_KEYS,
  TIZEN_INPUT_METHOD,
  TIZEN_KEY_MODE,
  TV_BACK_ACTION,
  TV_BACK_KEY_CODES,
  TV_EXIT_TARGET,
  bindAppVisibilityLifecycle,
  createTvExitConfirmationGuard,
  isTizenInputMethod,
  isTizenKeyRegistrationMode,
  isTvBackAction,
  isTvExitDispatchTarget,
  registerTizenHardwareKeys,
  type VisibilityDocumentLike,
  type VisibilityWindowLike,
} from '../tvDeviceLabGuard.ts';

interface MockVisibilityHarness {
  doc: VisibilityDocumentLike & {
    hidden: boolean;
    visibilityState: string;
    emit: (type: string) => void;
    listenerCount: () => number;
  };
  win: VisibilityWindowLike & {
    emit: (type: string) => void;
    listenerCount: () => number;
  };
}

function createVisibilityHarness(initialHidden = false): MockVisibilityHarness {
  const docListeners = new Map<string, Set<() => void>>();
  const winListeners = new Map<string, Set<() => void>>();

  const makeTarget = (map: Map<string, Set<() => void>>) => ({
    addEventListener(type: string, listener: () => void) {
      const set = map.get(type) ?? new Set<() => void>();
      set.add(listener);
      map.set(type, set);
    },
    removeEventListener(type: string, listener: () => void) {
      map.get(type)?.delete(listener);
    },
    emit(type: string) {
      for (const fn of [...(map.get(type) ?? [])]) fn();
    },
    listenerCount() {
      let total = 0;
      for (const set of map.values()) total += set.size;
      return total;
    },
  });

  const docBase = makeTarget(docListeners);
  const winBase = makeTarget(winListeners);

  return {
    doc: {
      hidden: initialHidden,
      visibilityState: initialHidden ? 'hidden' : 'visible',
      ...docBase,
    },
    win: { ...winBase },
  };
}

describe('Smart TV Device-Lab Hardening Guards (Tizen / webOS / Safari / Console)', () => {
  it('should freeze closed-world device-lab enum objects and validate runtime guards', () => {
    for (const obj of [TIZEN_INPUT_METHOD, TIZEN_KEY_MODE, TV_BACK_ACTION, TV_EXIT_TARGET]) {
      assert.equal(Object.isFrozen(obj), true);
    }
    assert.equal(isTizenInputMethod('registerKeyBatch'), true);
    assert.equal(isTizenInputMethod('unknownMethod'), false);
    assert.equal(isTizenKeyRegistrationMode('batch'), true);
    assert.equal(isTizenKeyRegistrationMode('invalid'), false);
    assert.equal(isTvBackAction('close-modal'), true);
    assert.equal(isTvBackAction('quit-now'), false);
    assert.equal(isTvExitDispatchTarget('tizen'), true);
    assert.equal(isTvExitDispatchTarget(123), false);
  });

  describe('registerTizenHardwareKeys', () => {
    it('should register all 6 default media keys via registerKeyBatch and unregister idempotently', () => {
      const registeredBatches: string[][] = [];
      const unregisteredBatches: string[][] = [];

      const handle = registerTizenHardwareKeys({
        runtimeGlobal: {
          tizen: {
            tvinputdevice: {
              registerKeyBatch: (keys) => { registeredBatches.push(keys); },
              unregisterKeyBatch: (keys) => { unregisteredBatches.push(keys); },
            },
          },
        },
      });

      assert.equal(handle.mode, 'batch');
      assert.deepEqual(handle.registeredKeys, DEFAULT_TIZEN_MEDIA_KEYS);
      assert.deepEqual(registeredBatches, [[...DEFAULT_TIZEN_MEDIA_KEYS]]);

      handle.unregister();
      handle.unregister();

      assert.deepEqual(unregisteredBatches, [[...DEFAULT_TIZEN_MEDIA_KEYS]]);
    });

    it('should fall back to legacy per-key registerKey and report unsupported key errors safely', () => {
      const registered: string[] = [];
      const unregistered: string[] = [];
      const reportedErrors: Array<{ key: string | undefined; message: string }> = [];

      const handle = registerTizenHardwareKeys({
        keys: ['MediaPlay', 'UnsupportedKey', 'MediaPause'],
        onError: (err, key) => {
          reportedErrors.push({ key, message: err instanceof Error ? err.message : String(err) });
        },
        runtimeGlobal: {
          tizen: {
            tvinputdevice: {
              registerKey: (key) => {
                if (key === 'UnsupportedKey') throw new Error('Key not supported on model');
                registered.push(key);
              },
              unregisterKey: (key) => { unregistered.push(key); },
            },
          },
        },
      });

      assert.equal(handle.mode, 'single');
      assert.deepEqual(handle.registeredKeys, ['MediaPlay', 'MediaPause']);
      assert.deepEqual(registered, ['MediaPlay', 'MediaPause']);
      assert.deepEqual(reportedErrors, [{ key: 'UnsupportedKey', message: 'Key not supported on model' }]);

      handle.unregister();
      handle.unregister();

      assert.deepEqual(unregistered, ['MediaPlay', 'MediaPause']);
    });

    it('should return a safe noop handle on non-Tizen environments', () => {
      const handle = registerTizenHardwareKeys({ runtimeGlobal: {} });
      assert.equal(handle.mode, 'noop');
      assert.deepEqual(handle.registeredKeys, []);
      assert.doesNotThrow(() => handle.unregister());
    });

    it('should fall back to per-key unregisterKey when unregisterKeyBatch throws', () => {
      const unregistered: string[] = [];
      const errors: unknown[] = [];

      const handle = registerTizenHardwareKeys({
        keys: ['MediaPlay', 'MediaStop'],
        onError: (err) => { errors.push(err); },
        runtimeGlobal: {
          tizen: {
            tvinputdevice: {
              registerKeyBatch: () => {},
              unregisterKeyBatch: () => { throw new Error('batch unregister failed'); },
              unregisterKey: (key) => { unregistered.push(key); },
            },
          },
        },
      });

      handle.unregister();
      assert.equal(errors.length, 1);
      assert.deepEqual(unregistered, ['MediaPlay', 'MediaStop']);
    });
  });

  describe('createTvExitConfirmationGuard', () => {
    it('should expose canonical Tizen (10009) and webOS (461) Back key codes', () => {
      assert.equal(TV_BACK_KEY_CODES.tizen, 10009);
      assert.equal(TV_BACK_KEY_CODES.webos, 461);
    });

    it('should prioritize closing an open modal over navigation or exit confirmation', () => {
      const guard = createTvExitConfirmationGuard({ runtimeGlobal: {} });
      const result = guard.handleBack('/', true);
      assert.deepEqual(result, { action: 'close-modal', exitDialogOpen: false });
      assert.equal(guard.isExitDialogOpen(), false);
    });

    it('should emit navigate-back when Back is pressed on a non-root route', () => {
      const guard = createTvExitConfirmationGuard({ runtimeGlobal: {} });
      const result = guard.handleBack('/details/feature-001/', false);
      assert.deepEqual(result, { action: 'navigate-back', exitDialogOpen: false });
      assert.equal(guard.isExitDialogOpen(), false);
    });

    it('should open exit confirmation on root Back and restore focus once on cancel', () => {
      let restoreFocusCount = 0;
      const guard = createTvExitConfirmationGuard({
        runtimeGlobal: {},
        onRestoreFocus: () => { restoreFocusCount += 1; },
      });

      const first = guard.handleBack('/', false);
      assert.deepEqual(first, { action: 'open-exit-dialog', exitDialogOpen: true });
      assert.equal(guard.isExitDialogOpen(), true);

      guard.cancelExit();
      guard.cancelExit();
      assert.equal(guard.isExitDialogOpen(), false);
      assert.equal(restoreFocusCount, 1);

      guard.handleBack('', false);
      const secondBack = guard.handleBack('/', false);
      assert.deepEqual(secondBack, { action: 'cancel-exit-dialog', exitDialogOpen: false });
      assert.equal(restoreFocusCount, 2);
    });

    it('should invoke custom exitApp, Tizen exit(), webOS platformBack(), or none deterministically', () => {
      let customExitCount = 0;
      const customGuard = createTvExitConfirmationGuard({
        exitApp: () => { customExitCount += 1; },
        runtimeGlobal: {},
      });
      customGuard.handleBack('/');
      assert.equal(customGuard.confirmExit(), 'custom');
      assert.equal(customExitCount, 1);
      assert.equal(customGuard.isExitDialogOpen(), false);

      let tizenExitCount = 0;
      const tizenGuard = createTvExitConfirmationGuard({
        runtimeGlobal: {
          tizen: { application: { getCurrentApplication: () => ({ exit: () => { tizenExitCount += 1; } }) } },
        },
      });
      tizenGuard.handleBack('/');
      assert.equal(tizenGuard.confirmExit(), 'tizen');
      assert.equal(tizenExitCount, 1);

      let webosBackCount = 0;
      const webosGuard = createTvExitConfirmationGuard({
        runtimeGlobal: { webOS: { platformBack: () => { webosBackCount += 1; } } },
      });
      webosGuard.handleBack('/');
      assert.equal(webosGuard.confirmExit(), 'webos');
      assert.equal(webosBackCount, 1);

      const desktopGuard = createTvExitConfirmationGuard({ runtimeGlobal: {} });
      assert.equal(desktopGuard.confirmExit(), 'none');
    });
  });

  describe('bindAppVisibilityLifecycle', () => {
    it('should deduplicate suspend across hidden + pagehide and resume once when visible again', () => {
      const { doc, win } = createVisibilityHarness(false);
      let suspendCount = 0;
      let resumeCount = 0;

      const handle = bindAppVisibilityLifecycle({
        documentTarget: doc,
        windowTarget: win,
        onSuspend: () => { suspendCount += 1; },
        onResume: () => { resumeCount += 1; },
      });

      assert.equal(handle.isSuspended(), false);

      doc.hidden = true;
      doc.visibilityState = 'hidden';
      doc.emit('visibilitychange');
      doc.emit('visibilitychange');
      win.emit('pagehide');

      assert.equal(suspendCount, 1);
      assert.equal(resumeCount, 0);
      assert.equal(handle.isSuspended(), true);

      doc.hidden = false;
      doc.visibilityState = 'visible';
      doc.emit('visibilitychange');
      doc.emit('visibilitychange');

      assert.equal(suspendCount, 1);
      assert.equal(resumeCount, 1);
      assert.equal(handle.isSuspended(), false);

      handle.destroy();
    });

    it('should trigger suspend on standalone pagehide and leak zero listeners after idempotent destroy', () => {
      const { doc, win } = createVisibilityHarness(false);
      let suspendCount = 0;
      let resumeCount = 0;

      const handle = bindAppVisibilityLifecycle({
        documentTarget: doc,
        windowTarget: win,
        onSuspend: () => { suspendCount += 1; },
        onResume: () => { resumeCount += 1; },
      });

      assert.equal(doc.listenerCount(), 1);
      assert.equal(win.listenerCount(), 1);

      win.emit('pagehide');
      assert.equal(suspendCount, 1);
      assert.equal(handle.isSuspended(), true);

      handle.destroy();
      handle.destroy();

      assert.equal(doc.listenerCount(), 0);
      assert.equal(win.listenerCount(), 0);

      doc.hidden = false;
      doc.visibilityState = 'visible';
      doc.emit('visibilitychange');
      assert.equal(resumeCount, 0);
    });

    it('should respect an initially hidden document and resume when it becomes visible', () => {
      const { doc, win } = createVisibilityHarness(true);
      let suspendCount = 0;
      let resumeCount = 0;

      const handle = bindAppVisibilityLifecycle({
        documentTarget: doc,
        windowTarget: win,
        onSuspend: () => { suspendCount += 1; },
        onResume: () => { resumeCount += 1; },
      });

      assert.equal(handle.isSuspended(), true);
      doc.hidden = false;
      doc.visibilityState = 'visible';
      doc.emit('visibilitychange');

      assert.equal(suspendCount, 0);
      assert.equal(resumeCount, 1);
      assert.equal(handle.isSuspended(), false);
      handle.destroy();
    });
  });
});

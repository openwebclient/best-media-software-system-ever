import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PLAYBACK_ORIENTATION_MODE,
  bindMobileTouchGestures,
  createDoubleTapSeekDetector,
  createHorizontalSwipeHandlers,
  isPlaybackOrientationMode,
  lockPlaybackOrientation,
} from '../mobileTouchGestures.ts';

function createMockTarget() {
  const listeners = new Map<string, Set<EventListener>>();
  const target: EventTarget = {
    addEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (typeof fn !== 'function') return;
      let set = listeners.get(type);
      if (!set) { set = new Set(); listeners.set(type, set); }
      set.add(fn);
    },
    removeEventListener(type: string, fn: EventListenerOrEventListenerObject | null) {
      if (typeof fn === 'function') listeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev: Event): boolean {
      for (const fn of listeners.get(ev.type) ?? []) fn(ev);
      return true;
    },
  };
  return { target, listeners };
}

describe('mobileTouchGestures', () => {
  it('detects left/right double-tap seek within tap window and ignores expired or mismatched sides', () => {
    let clock = 1000;
    const seeks: number[] = [];
    const tap = createDoubleTapSeekDetector({ onSeek: (d) => seeks.push(d), tapWindowMs: 300, now: () => clock });

    assert.equal(tap(50, 400), 0);
    clock += 150;
    assert.equal(tap(60, 400), -10);

    clock += 500;
    assert.equal(tap(350, 400), 0);
    clock += 400;
    assert.equal(tap(360, 400), 0);
    clock += 120;
    assert.equal(tap(370, 400), 10);

    assert.equal(tap(Number.NaN, 400), 0);
    assert.equal(tap(100, 0), 0);
    assert.deepEqual(seeks, [-10, 10]);
  });

  it('detects horizontal drawer swipe open/close gestures while rejecting vertical scrolls and short taps', () => {
    const swipes: boolean[] = [];
    const h = createHorizontalSwipeHandlers({ onSwipe: (open) => swipes.push(open), thresholdPx: 48 });

    h.onTouchStart({ touches: [{ clientX: 20, clientY: 100 }] });
    assert.equal(h.onTouchEnd({ changedTouches: [{ clientX: 90, clientY: 110 }] }), true);

    h.onTouchStart({ touches: [{ clientX: 200, clientY: 100 }] });
    assert.equal(h.onTouchEnd({ changedTouches: [{ clientX: 110, clientY: 105 }] }), true);

    h.onTouchStart({ touches: [{ clientX: 100, clientY: 100 }] });
    assert.equal(h.onTouchEnd({ changedTouches: [{ clientX: 160, clientY: 220 }] }), false);

    h.onTouchStart({ touches: [{ clientX: 100, clientY: 100 }] });
    assert.equal(h.onTouchEnd({ changedTouches: [{ clientX: 120, clientY: 100 }] }), false);

    assert.deepEqual(swipes, [true, false]);
  });

  it('safely wraps screen.orientation.lock/unlock without throwing when unsupported or rejected', async () => {
    const calls: string[] = [];
    assert.equal(await lockPlaybackOrientation('landscape', null), false);
    assert.equal(await lockPlaybackOrientation('landscape', { orientation: {} }), false);
    assert.equal(await lockPlaybackOrientation('unlock', { orientation: {} }), false);

    assert.equal(
      await lockPlaybackOrientation('landscape', {
        orientation: {
          lock: async (m) => { calls.push(`lock:${m}`); },
          unlock: () => { calls.push('unlock'); },
        },
      }),
      true,
    );
    assert.equal(
      await lockPlaybackOrientation('unlock', {
        orientation: {
          unlock: () => { calls.push('unlock'); },
        },
      }),
      true,
    );
    assert.equal(
      await lockPlaybackOrientation('portrait', {
        orientation: {
          lock: async () => { throw new Error('NotAllowedError'); },
        },
      }),
      false,
    );
    assert.deepEqual(calls, ['lock:landscape', 'unlock']);
  });

  it('binds shell drawer swipe and player double-tap seek listeners and removes them cleanly', () => {
    const shell = createMockTarget();
    const player = createMockTarget();
    const drawerStates: boolean[] = [];
    const seeks: number[] = [];

    const unbind = bindMobileTouchGestures(
      shell.target,
      player.target,
      (open) => drawerStates.push(open),
      (delta) => seeks.push(delta),
      () => 400,
    );

    const makeTouchEv = (type: string, x: number, y: number, key: 'touches' | 'changedTouches') =>
      Object.assign(new Event(type), { [key]: [{ clientX: x, clientY: y }] });

    shell.target.dispatchEvent(makeTouchEv('touchstart', 10, 50, 'touches'));
    shell.target.dispatchEvent(makeTouchEv('touchend', 120, 55, 'changedTouches'));

    player.target.dispatchEvent(makeTouchEv('touchend', 320, 100, 'changedTouches'));
    player.target.dispatchEvent(makeTouchEv('touchend', 330, 100, 'changedTouches'));

    assert.deepEqual(drawerStates, [true]);
    assert.deepEqual(seeks, [10]);

    unbind();
    assert.equal(shell.listeners.get('touchstart')?.size ?? 0, 0);
    assert.equal(shell.listeners.get('touchend')?.size ?? 0, 0);
    assert.equal(player.listeners.get('touchend')?.size ?? 0, 0);
  });

  it('exposes frozen PLAYBACK_ORIENTATION_MODE enum-object and isPlaybackOrientationMode guard', () => {
    assert.equal(Object.isFrozen(PLAYBACK_ORIENTATION_MODE), true);
    for (const mode of Object.values(PLAYBACK_ORIENTATION_MODE)) {
      assert.equal(isPlaybackOrientationMode(mode), true);
    }
    assert.equal(isPlaybackOrientationMode('auto'), false);
    assert.equal(isPlaybackOrientationMode(null), false);
  });
});

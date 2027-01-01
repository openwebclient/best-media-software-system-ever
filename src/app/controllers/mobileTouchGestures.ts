/** Minimal touch coordinate structure compatible with DOM `Touch` and unit-test mocks. */
export interface TouchPointLike { readonly clientX: number; readonly clientY: number; }

/** Minimal touch event shape compatible with DOM `TouchEvent` and synthetic test events. */
export interface TouchEventLike { readonly touches?: ArrayLike<TouchPointLike>; readonly changedTouches?: ArrayLike<TouchPointLike>; }

/** Supported screen orientation lock modes for mobile playback. */
export const PLAYBACK_ORIENTATION_MODE = Object.freeze({
  LANDSCAPE: 'landscape',
  PORTRAIT: 'portrait',
  UNLOCK: 'unlock',
} as const);

/** Derived union of supported screen orientation lock modes for mobile playback. */
export type PlaybackOrientationMode = (typeof PLAYBACK_ORIENTATION_MODE)[keyof typeof PLAYBACK_ORIENTATION_MODE];

const PLAYBACK_ORIENTATION_MODE_SET: ReadonlySet<string> = new Set(Object.values(PLAYBACK_ORIENTATION_MODE));

/** Runtime type guard for `PlaybackOrientationMode`. */
export const isPlaybackOrientationMode = (value: unknown): value is PlaybackOrientationMode =>
  typeof value === 'string' && PLAYBACK_ORIENTATION_MODE_SET.has(value);

/** Orientation lock target accepted by `screen.orientation.lock()`. */
export type PlaybackOrientationLockTarget = Exclude<PlaybackOrientationMode, typeof PLAYBACK_ORIENTATION_MODE.UNLOCK>;

/** Structural subset of `window.screen` exposing the Screen Orientation API. */
export interface OrientationScreenLike {
  readonly orientation?: { readonly lock?: (orientation: PlaybackOrientationLockTarget) => Promise<void>; readonly unlock?: () => void } | null;
}

const readProp = (target: unknown, key: PropertyKey): unknown =>
  (target && typeof target === 'object' ? Reflect.get(target, key) : null);

const readTouchPoint = (event: object, primaryKey: 'touches' | 'changedTouches', fallbackKey?: 'touches' | 'changedTouches'): TouchPointLike | null => {
  const firstTouch = readProp(readProp(event, primaryKey), 0) ?? (fallbackKey ? readProp(readProp(event, fallbackKey), 0) : null);
  const clientX = readProp(firstTouch, 'clientX'), clientY = readProp(firstTouch, 'clientY');
  return typeof clientX === 'number' && typeof clientY === 'number' ? { clientX, clientY } : null;
};

/** Safely locks or unlocks screen orientation without throwing when unsupported or rejected. */
export const lockPlaybackOrientation = async (
  mode: PlaybackOrientationMode,
  screenRef: OrientationScreenLike | null | undefined = typeof screen < 'u' ? screen : null,
): Promise<boolean> => {
  try {
    const o = screenRef?.orientation;
    if (!o) return false;
    if (mode === PLAYBACK_ORIENTATION_MODE.UNLOCK) { o.unlock?.(); return Boolean(o.unlock); }
    if (!o.lock) return false;
    await o.lock(mode);
    return true;
  } catch { return false; }
};

/** Creates a left/right double-tap seek detector returning `-seekSec`, `+seekSec`, or `0`. */
export const createDoubleTapSeekDetector = ({
  onSeek, tapWindowMs = 300, seekSec = 10, splitRatio = 0.5, now = Date.now,
}: {
  readonly onSeek: (deltaSec: number) => void;
  readonly tapWindowMs?: number;
  readonly seekSec?: number;
  readonly splitRatio?: number;
  readonly now?: () => number;
}): ((clientX: number, containerWidth: number) => number) => {
  let lastTapAt = 0, lastSide = 0;

  return (clientX: number, containerWidth: number): number => {
    if (!(containerWidth > 0) || !Number.isFinite(clientX)) return 0;

    const timestamp = now();
    const side = clientX < containerWidth * splitRatio ? -1 : 1;
    if (lastSide === side && timestamp - lastTapAt <= tapWindowMs) {
      lastTapAt = 0;
      lastSide = 0;
      onSeek(side * seekSec);
      return side * seekSec;
    }

    lastTapAt = timestamp;
    lastSide = side;
    return 0;
  };
};

/** Creates `touchstart`/`touchend` handlers detecting horizontal drawer swipe open/close gestures. */
export const createHorizontalSwipeHandlers = ({
  onSwipe, thresholdPx = 48, maxVerticalRatio = 0.75,
}: {
  readonly onSwipe: (open: boolean) => void;
  readonly thresholdPx?: number;
  readonly maxVerticalRatio?: number;
}) => {
  let startPoint: TouchPointLike | null = null;

  return {
    onTouchStart: (event: TouchEventLike | Event): void => {
      startPoint = readTouchPoint(event, 'touches', 'changedTouches');
    },
    onTouchEnd: (event: TouchEventLike | Event): boolean => {
      const endPoint = readTouchPoint(event, 'changedTouches', 'touches');
      const origin = startPoint;
      startPoint = null;
      if (!origin || !endPoint) return false;

      const dx = endPoint.clientX - origin.clientX;
      const dy = endPoint.clientY - origin.clientY;
      if (Math.abs(dx) < thresholdPx || Math.abs(dy) > Math.abs(dx) * maxVerticalRatio) return false;

      onSwipe(dx > 0);
      return true;
    },
  };
};

/** Binds mobile drawer swipe and player double-tap seek touch gestures with symmetric cleanup. */
export const bindMobileTouchGestures = (
  shellEl: EventTarget | null,
  playerHost: EventTarget | null = null,
  onSwipe?: (open: boolean) => void,
  onSeek?: (deltaSec: number) => void,
  getHostWidth?: () => number,
): (() => void) => {
  const cleanups: Array<() => void> = [];
  const listen = (el: EventTarget, eventName: string, handler: EventListener): void => {
    el.addEventListener?.(eventName, handler, { passive: true });
    cleanups.push(() => el.removeEventListener?.(eventName, handler));
  };

  if (onSwipe && shellEl) {
    const swipe = createHorizontalSwipeHandlers({ onSwipe });
    listen(shellEl, 'touchstart', swipe.onTouchStart);
    listen(shellEl, 'touchend', swipe.onTouchEnd);
  }

  if (onSeek && playerHost) {
    const detectDoubleTap = createDoubleTapSeekDetector({ onSeek });
    listen(playerHost, 'touchend', (event) => {
      const point = readTouchPoint(event, 'changedTouches');
      if (point) detectDoubleTap(point.clientX, getHostWidth?.() ?? 390);
    });
  }

  return () => cleanups.forEach((cleanup) => cleanup());
};

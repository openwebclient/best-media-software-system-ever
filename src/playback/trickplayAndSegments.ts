import type {
  MediaSegmentRecord,
  TrickplayManifest,
  TrickplayTileFrame,
} from './types.ts';

export type {
  MediaSegmentRecord,
  TrickplayManifest,
  TrickplayTileFrame,
} from './types.ts';

/** Raw Jellyfin 10.10 `/MediaSegments/{itemId}` item shape using 100-nanosecond ticks. */
export interface JellyfinMediaSegmentDto {
  readonly Id?: string;
  readonly Type?: string;
  readonly StartTicks?: number;
  readonly EndTicks?: number;
}

/** Policy controlling automatic vs. prompt-only skipping for MediaSegments. */
export interface SegmentSkipPolicy {
  readonly autoSkipIntro?: boolean;
  readonly autoSkipOutro?: boolean;
  readonly autoSkipRecap?: boolean;
}

/** Evaluation verdict for the current playback position against loaded MediaSegments. */
export interface SegmentSkipEvaluation {
  readonly activeSegment: MediaSegmentRecord | null;
  readonly shouldAutoSkip: boolean;
  readonly targetSeekSec: number | null;
  readonly buttonLabel: string | null;
}

const TICKS_PER_SECOND = 10_000_000;
const VALID_SEGMENT_TYPES = new Set(['Intro', 'Outro', 'Recap', 'Commercial', 'Preview']);

/** Resolves the exact Jellyfin 10.10+ tiled JPEG sprite sheet URL and CSS coordinates for a scrub timestamp. */
export function resolveTrickplayTile(
  manifest: TrickplayManifest,
  timeSec: number,
): TrickplayTileFrame {
  const intervalMs = Math.max(100, manifest.intervalMs);
  const perSheet = Math.max(1, manifest.tileWidth * manifest.tileHeight);
  const maxIndex = Math.max(0, manifest.thumbnailCount - 1);
  const safeTimeSec = Math.max(0, Number.isFinite(timeSec) ? timeSec : 0);
  const globalIndex = Math.min(maxIndex, Math.max(0, Math.floor((safeTimeSec * 1000) / intervalMs)));

  const sheetIndex = Math.floor(globalIndex / perSheet);
  const tileIndex = globalIndex % perSheet;
  const col = tileIndex % manifest.tileWidth;
  const row = Math.floor(tileIndex / manifest.tileWidth);

  const offsetX = col * manifest.width;
  const offsetY = row * manifest.height;
  const base = manifest.serverUrl.replace(/\/+$/, '');
  const query = manifest.mediaSourceId
    ? `?mediaSourceId=${encodeURIComponent(manifest.mediaSourceId)}`
    : '';
  const spriteUrl = `${base}/Videos/${encodeURIComponent(manifest.itemId)}/Trickplay/${manifest.width}/${sheetIndex}.jpg${query}`;

  return Object.freeze({
    spriteUrl,
    sheetIndex,
    tileIndex,
    offsetX,
    offsetY,
    width: manifest.width,
    height: manifest.height,
    backgroundPosition: `-${offsetX}px -${offsetY}px`,
    backgroundSize: `${manifest.tileWidth * manifest.width}px ${manifest.tileHeight * manifest.height}px`,
    clampedTimeSec: (globalIndex * intervalMs) / 1000,
  });
}

/** Normalizes raw Jellyfin `/MediaSegments/{itemId}` tick entries into sorted second-based segments. */
export function normalizeJellyfinMediaSegments(
  items: readonly JellyfinMediaSegmentDto[],
): readonly MediaSegmentRecord[] {
  const normalized: MediaSegmentRecord[] = [];

  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i];
    if (!raw) continue;

    const startSec = Math.max(0, Number(raw.StartTicks ?? 0) / TICKS_PER_SECOND);
    const endSec = Math.max(0, Number(raw.EndTicks ?? 0) / TICKS_PER_SECOND);
    if (endSec <= startSec) continue;

    const rawType = String(raw.Type ?? 'Unknown');
    const type = (VALID_SEGMENT_TYPES.has(rawType) ? rawType : 'Unknown') as MediaSegmentRecord['type'];
    normalized.push(Object.freeze({ id: String(raw.Id || `seg-${i}`), type, startSec, endSec }));
  }

  return Object.freeze(normalized.sort((a, b) => a.startSec - b.startSec));
}

/** Evaluates active MediaSegment and returns a one-shot auto-skip verdict without trapping manual rewinds. */
export function evaluateMediaSegmentSkip(
  segments: readonly MediaSegmentRecord[],
  positionSec: number,
  policy: SegmentSkipPolicy = {},
  skippedSegmentIds: ReadonlySet<string> = new Set(),
): SegmentSkipEvaluation {
  const active = segments.find((s) => positionSec >= s.startSec && positionSec < s.endSec) ?? null;
  if (!active) {
    return Object.freeze({
      activeSegment: null,
      shouldAutoSkip: false,
      targetSeekSec: null,
      buttonLabel: null,
    });
  }

  const autoEligible =
    (active.type === 'Intro' && Boolean(policy.autoSkipIntro)) ||
    (active.type === 'Outro' && Boolean(policy.autoSkipOutro)) ||
    (active.type === 'Recap' && Boolean(policy.autoSkipRecap));

  return Object.freeze({
    activeSegment: active,
    shouldAutoSkip: autoEligible && !skippedSegmentIds.has(active.id),
    targetSeekSec: active.endSec,
    buttonLabel: `Skip ${active.type}`,
  });
}

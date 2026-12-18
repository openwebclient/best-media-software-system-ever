import type { MediaSegmentRecord, TrickplayManifest, TrickplayTileFrame } from './types.ts';

export type { MediaSegmentRecord, TrickplayManifest, TrickplayTileFrame } from './types.ts';

/** Raw Jellyfin 10.10 `/MediaSegments/{itemId}` item shape using 100-nanosecond ticks. */
export interface JellyfinMediaSegmentDto {
  readonly Id?: string; readonly Type?: string; readonly StartTicks?: number; readonly EndTicks?: number;
}
/** Policy controlling automatic vs. prompt-only skipping for MediaSegments. */
export interface SegmentSkipPolicy {
  readonly autoSkipIntro?: boolean; readonly autoSkipOutro?: boolean; readonly autoSkipRecap?: boolean;
}
/** Evaluation verdict for the current playback position against loaded MediaSegments. */
export interface SegmentSkipEvaluation {
  readonly activeSegment: MediaSegmentRecord | null; readonly shouldAutoSkip: boolean;
  readonly targetSeekSec: number | null; readonly buttonLabel: string | null;
}

const VALID_TYPES = new Set(['Intro', 'Outro', 'Recap', 'Commercial', 'Preview']);

/** Resolves the exact Jellyfin 10.10+ tiled JPEG sprite sheet URL and CSS coordinates for a scrub timestamp. */
export function resolveTrickplayTile(m: TrickplayManifest, timeSec: number): TrickplayTileFrame {
  const intervalMs = Math.max(100, m.intervalMs), perSheet = Math.max(1, m.tileWidth * m.tileHeight);
  const idx = Math.min(Math.max(0, m.thumbnailCount - 1), Math.max(0, Math.floor((Math.max(0, Number.isFinite(timeSec) ? timeSec : 0) * 1000) / intervalMs)));
  const sheetIndex = Math.floor(idx / perSheet), tileIndex = idx % perSheet;
  const offsetX = (tileIndex % m.tileWidth) * m.width, offsetY = Math.floor(tileIndex / m.tileWidth) * m.height;
  const q = m.mediaSourceId ? `?mediaSourceId=${encodeURIComponent(m.mediaSourceId)}` : '';

  return Object.freeze({
    spriteUrl: `${m.serverUrl.replace(/\/+$/, '')}/Videos/${encodeURIComponent(m.itemId)}/Trickplay/${m.width}/${sheetIndex}.jpg${q}`,
    sheetIndex, tileIndex, offsetX, offsetY, width: m.width, height: m.height,
    backgroundPosition: `-${offsetX}px -${offsetY}px`,
    backgroundSize: `${m.tileWidth * m.width}px ${m.tileHeight * m.height}px`,
    clampedTimeSec: (idx * intervalMs) / 1000,
  });
}

/** Normalizes raw Jellyfin `/MediaSegments/{itemId}` tick entries into sorted second-based segments. */
export function normalizeJellyfinMediaSegments(items: readonly JellyfinMediaSegmentDto[]): readonly MediaSegmentRecord[] {
  const out: MediaSegmentRecord[] = [];
  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i];
    if (!raw) continue;
    const startSec = Math.max(0, Number(raw.StartTicks ?? 0) / 1e7), endSec = Math.max(0, Number(raw.EndTicks ?? 0) / 1e7);
    if (endSec <= startSec) continue;
    const rawType = String(raw.Type ?? 'Unknown');
    out.push(Object.freeze({ id: String(raw.Id || `seg-${i}`), type: (VALID_TYPES.has(rawType) ? rawType : 'Unknown') as MediaSegmentRecord['type'], startSec, endSec }));
  }
  return Object.freeze(out.sort((a, b) => a.startSec - b.startSec));
}

/** Evaluates active MediaSegment and returns a one-shot auto-skip verdict without trapping manual rewinds. */
export function evaluateMediaSegmentSkip(
  segments: readonly MediaSegmentRecord[], positionSec: number, policy: SegmentSkipPolicy = {}, skipped: ReadonlySet<string> = new Set(),
): SegmentSkipEvaluation {
  const active = segments.find((s) => positionSec >= s.startSec && positionSec < s.endSec) ?? null;
  if (!active) return Object.freeze({ activeSegment: null, shouldAutoSkip: false, targetSeekSec: null, buttonLabel: null });

  const auto = (active.type === 'Intro' && policy.autoSkipIntro) || (active.type === 'Outro' && policy.autoSkipOutro) || (active.type === 'Recap' && policy.autoSkipRecap);
  return Object.freeze({ activeSegment: active, shouldAutoSkip: Boolean(auto) && !skipped.has(active.id), targetSeekSec: active.endSec, buttonLabel: `Skip ${active.type}` });
}

import type {
  ActiveSubtitleCue, ActiveSubtitleFrame, JassubInstanceLike, JassubSubtitleEngine, JassubSubtitleEngineOptions,
} from './types.ts';

export type {
  ActiveSubtitleCue, ActiveSubtitleFrame, JassubConstructorLike, JassubInstanceLike, JassubSubtitleEngine, JassubSubtitleEngineOptions,
} from './types.ts';

/** Default CJK/Unicode fallback font bundled when embedded MKV fonts are absent. */
export const DEFAULT_FALLBACK_FONT = '/fonts/NotoSans-Regular.woff2';

/** Clamps subtitle sync offsets to `[-10000, +10000]` milliseconds. */
export const clampOffsetMs = (raw: number): number => (Number.isFinite(raw) ? Math.max(-10_000, Math.min(10_000, Math.round(raw))) : 0);

function parseAssTime(raw: string): number {
  const m = /^(\d+):(\d{2}):(\d{2})(?:[.,](\d{1,3}))?$/.exec(raw.trim());
  if (!m) return 0;
  const frac = m[4] ?? '0';
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(frac) / (frac.length === 2 ? 100 : 1000);
}

/** Parses styled ASS/SSA `Dialogue:` lines (preserving `{\anN}` alignment & signs) or WebVTT cues. */
export function parseStyledSubtitleCues(content: string): readonly ActiveSubtitleCue[] {
  const cues: ActiveSubtitleCue[] = [];
  for (const line of content.split(/\r?\n/)) {
    if (!line.startsWith('Dialogue:')) continue;
    const parts = line.slice(9).split(',');
    if (parts.length < 10) continue;

    const startSec = parseAssTime(parts[1] ?? ''), endSec = parseAssTime(parts[2] ?? '');
    const raw = parts.slice(9).join(','), align = /\{[^}]*\\an(\d)/.exec(raw);
    const text = raw.replace(/\{[^}]*\}/g, '').replace(/\\N|\\n/g, '\n').trim();
    if (text && endSec > startSec) {
      cues.push(Object.freeze({ startSec, endSec, style: (parts[3] ?? 'Default').trim() || 'Default', alignment: align ? Number(align[1]) : 2, text }));
    }
  }
  return Object.freeze(cues);
}

/** Resolves embedded MKV font attachments plus a guaranteed CJK/Unicode fallback font. */
export function resolveSubtitleFonts(attachments: readonly string[] = [], fallbackFontUrl = DEFAULT_FALLBACK_FONT): readonly string[] {
  return Object.freeze([...new Set([...attachments, fallbackFontUrl].map((u) => String(u || '').trim()).filter(Boolean))]);
}

/** Creates a 60fps WASM JASSUB (`libass`) subtitle engine with ±ms sync offset and dual-subtitle support. */
export function createJassubSubtitleEngine(options: JassubSubtitleEngineOptions = {}): JassubSubtitleEngine {
  const workerUrl = options.workerUrl ?? '/assets/jassub/jassub-worker.js';
  const wasmUrl = options.wasmUrl ?? '/assets/jassub/jassub-worker.wasm';
  const fallbackFont = options.fallbackFontUrl ?? DEFAULT_FALLBACK_FONT;
  const resolvedFonts = resolveSubtitleFonts(options.fontAttachmentUrls, fallbackFont);
  const Ctor = options.jassubConstructor ?? null;
  const engineMode: 'jassub-wasm' | 'ass-fallback' = Ctor ? 'jassub-wasm' : 'ass-fallback';

  let offsetMs = clampOffsetMs(options.initialOffsetMs ?? 0);
  let primaryCues: readonly ActiveSubtitleCue[] = [], secondaryCues: readonly ActiveSubtitleCue[] = [];
  let primaryLabel: string | null = null, secondaryLabel: string | null = null;
  let inst: JassubInstanceLike | null = null, destroyed = false;

  const ensureJassub = (subContent: string): void => {
    if (!Ctor || destroyed) return;
    if (!inst) inst = new Ctor({ video: options.video, canvas: options.canvas, subContent, workerUrl, wasmUrl, fonts: resolvedFonts, fallbackFont, timeOffset: offsetMs / 1000 });
    else inst.setTrack(subContent);
  };

  return Object.freeze({
    engineMode,
    getResolvedFonts: () => resolvedFonts,
    getSyncOffsetMs: () => offsetMs,
    setSyncOffsetMs(nextMs: number) { offsetMs = clampOffsetMs(nextMs); if (inst) inst.timeOffset = offsetMs / 1000; return offsetMs; },
    setPrimarySubtitleTrack(content: string, label = 'Primary') {
      if (destroyed) return;
      primaryLabel = label; primaryCues = parseStyledSubtitleCues(content); ensureJassub(content);
    },
    setSecondarySubtitleTrack(content: string | null, label = 'Secondary') {
      if (destroyed) return;
      secondaryLabel = content ? label : null;
      secondaryCues = content ? parseStyledSubtitleCues(content) : [];
    },
    getTrackLabels: () => ({ primary: primaryLabel, secondary: secondaryLabel }),
    getActiveCuesAt(timeSec: number): ActiveSubtitleFrame {
      const t = timeSec + offsetMs / 1000, match = (c: ActiveSubtitleCue) => t >= c.startSec && t <= c.endSec;
      return Object.freeze({ timeSec, offsetMs, engineMode, primary: Object.freeze(primaryCues.filter(match)), secondary: Object.freeze(secondaryCues.filter(match)) });
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      inst?.freeTrack?.();
      inst?.destroy();

      inst = null;
      primaryCues = [];
      secondaryCues = [];
    },
  });
}

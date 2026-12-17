import {
  clampOffsetMs,
  DEFAULT_FALLBACK_FONT,
  parseStyledSubtitleCues,
  resolveSubtitleFonts,
} from './assSubtitleParser.ts';
import type {
  ActiveSubtitleCue,
  ActiveSubtitleFrame,
  JassubInstanceLike,
  JassubSubtitleEngine,
  JassubSubtitleEngineOptions,
} from './types.ts';

export { parseStyledSubtitleCues, resolveSubtitleFonts } from './assSubtitleParser.ts';
export type {
  ActiveSubtitleCue,
  ActiveSubtitleFrame,
  JassubConstructorLike,
  JassubInstanceLike,
  JassubSubtitleEngine,
  JassubSubtitleEngineOptions,
} from './types.ts';

/** Creates a 60fps WASM JASSUB (`libass`) subtitle engine with ±ms sync offset and dual-subtitle support. */
export function createJassubSubtitleEngine(
  options: JassubSubtitleEngineOptions = {},
): JassubSubtitleEngine {
  const workerUrl = options.workerUrl ?? '/assets/jassub/jassub-worker.js';
  const wasmUrl = options.wasmUrl ?? '/assets/jassub/jassub-worker.wasm';
  const fallbackFontUrl = options.fallbackFontUrl ?? DEFAULT_FALLBACK_FONT;
  const resolvedFonts = resolveSubtitleFonts(options.fontAttachmentUrls, fallbackFontUrl);

  let offsetMs = clampOffsetMs(options.initialOffsetMs ?? 0);
  let primaryCues: readonly ActiveSubtitleCue[] = [];
  let secondaryCues: readonly ActiveSubtitleCue[] = [];

  let primaryLabel: string | null = null;
  let secondaryLabel: string | null = null;
  let jassubInstance: JassubInstanceLike | null = null;
  let destroyed = false;

  const Ctor = options.jassubConstructor ?? null;
  const engineMode: 'jassub-wasm' | 'ass-fallback' = Ctor ? 'jassub-wasm' : 'ass-fallback';

  function ensureJassub(subContent: string): void {
    if (!Ctor || destroyed) return;

    if (!jassubInstance) {
      jassubInstance = new Ctor({
        video: options.video,
        canvas: options.canvas,
        subContent,
        workerUrl,
        wasmUrl,
        fonts: resolvedFonts,
        fallbackFont: fallbackFontUrl,
        timeOffset: offsetMs / 1000,
      });
      return;
    }

    jassubInstance.setTrack(subContent);
  }

  return Object.freeze({
    engineMode,
    getResolvedFonts: () => resolvedFonts,
    getSyncOffsetMs: () => offsetMs,
    setSyncOffsetMs(nextMs: number) {
      offsetMs = clampOffsetMs(nextMs);
      if (jassubInstance) jassubInstance.timeOffset = offsetMs / 1000;
      return offsetMs;
    },
    setPrimarySubtitleTrack(content: string, label = 'Primary') {
      if (destroyed) return;
      primaryLabel = label;
      primaryCues = parseStyledSubtitleCues(content);
      ensureJassub(content);
    },
    setSecondarySubtitleTrack(content: string | null, label = 'Secondary') {
      if (destroyed) return;
      if (!content) {
        secondaryLabel = null;
        secondaryCues = [];
        return;
      }
      secondaryLabel = label;
      secondaryCues = parseStyledSubtitleCues(content);
    },
    getTrackLabels: () => ({ primary: primaryLabel, secondary: secondaryLabel }),
    getActiveCuesAt(timeSec: number): ActiveSubtitleFrame {
      const shifted = timeSec + offsetMs / 1000;
      const match = (c: ActiveSubtitleCue) => shifted >= c.startSec && shifted <= c.endSec;

      return Object.freeze({
        timeSec,
        offsetMs,
        engineMode,
        primary: Object.freeze(primaryCues.filter(match)),
        secondary: Object.freeze(secondaryCues.filter(match)),
      });
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;

      jassubInstance?.freeTrack?.();
      jassubInstance?.destroy();
      jassubInstance = null;
      primaryCues = [];
      secondaryCues = [];
    },
  });
}

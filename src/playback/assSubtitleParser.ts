import type { ActiveSubtitleCue } from './types.ts';

/** Default CJK/Unicode fallback font bundled when embedded MKV fonts are absent. */
export const DEFAULT_FALLBACK_FONT = '/fonts/NotoSans-Regular.woff2';

const MAX_OFFSET_MS = 10_000;

/** Clamps subtitle sync offsets to `[-10000, +10000]` milliseconds. */
export function clampOffsetMs(raw: number): number {
  if (!Number.isFinite(raw)) return 0;

  return Math.max(-MAX_OFFSET_MS, Math.min(MAX_OFFSET_MS, Math.round(raw)));
}

function parseAssTimestamp(raw: string): number {
  const m = /^(\d+):(\d{2}):(\d{2})(?:[.,](\d{1,3}))?$/.exec(raw.trim());
  if (!m) return 0;

  const h = Number(m[1]);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  const fracRaw = m[4] ?? '0';
  const frac = fracRaw.length === 2 ? Number(fracRaw) / 100 : Number(fracRaw) / 1000;

  return h * 3600 + min * 60 + sec + frac;
}

/** Parses styled ASS/SSA `Dialogue:` lines (preserving `{\anN}` alignment & signs) or WebVTT cues. */
export function parseStyledSubtitleCues(content: string): readonly ActiveSubtitleCue[] {
  const cues: ActiveSubtitleCue[] = [];
  const lines = content.split(/\r?\n/);

  for (const line of lines) {
    if (!line.startsWith('Dialogue:')) continue;

    const rest = line.slice('Dialogue:'.length);
    const parts = rest.split(',');
    if (parts.length < 10) continue;

    const startSec = parseAssTimestamp(parts[1] ?? '');
    const endSec = parseAssTimestamp(parts[2] ?? '');
    const style = (parts[3] ?? 'Default').trim() || 'Default';

    const rawText = parts.slice(9).join(',');
    const alignMatch = /\{[^}]*\\an(\d)/.exec(rawText);
    const alignment = alignMatch ? Number(alignMatch[1]) : 2;
    const cleanText = rawText
      .replace(/\{[^}]*\}/g, '')
      .replace(/\\N|\\n/g, '\n')
      .trim();

    if (cleanText && endSec > startSec) {
      cues.push(Object.freeze({ startSec, endSec, style, alignment, text: cleanText }));
    }
  }

  return Object.freeze(cues);
}

/** Resolves embedded MKV font attachments plus a guaranteed CJK/Unicode fallback font. */
export function resolveSubtitleFonts(
  attachments: readonly string[] = [],
  fallbackFontUrl = DEFAULT_FALLBACK_FONT,
): readonly string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  for (const url of [...attachments, fallbackFontUrl]) {
    const clean = String(url || '').trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }

  return Object.freeze(out);
}

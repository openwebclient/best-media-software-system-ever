import type { PlaybackInfoResult, PlaybackState } from 'shared-browser-client-components';

/** Returns true when `value` is a non-null, non-array plain object record. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Returns an array of plain records filtered safely from an unknown value. */
export function toRecordArray(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return [];
  const out: Array<Record<string, unknown>> = [];
  for (const entry of value) {
    if (isRecord(entry)) out.push(entry);
  }
  return out;
}

/** Extracts a string-valued dictionary from an unknown input when all entries are strings. */
export function toStringRecord(value: unknown): Record<string, string> | undefined {
  if (!isRecord(value)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

/** Reads an optional string field from an unknown record. */
export const readOptString = (obj: unknown, key: string): string | undefined =>
  (isRecord(obj) && typeof obj[key] === 'string' ? obj[key] : undefined);

/** Reads an optional finite number field from an unknown record. */
export const readOptNumber = (obj: unknown, key: string): number | undefined =>
  (isRecord(obj) && typeof obj[key] === 'number' && Number.isFinite(obj[key]) ? obj[key] : undefined);

/** Safely parses a JSON string into an unknown value, returning `null` on invalid JSON. */
export function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Copies optional string-valued keys from a record without emitting undefined properties. */
export function pickStrings<K extends string>(
  src: Record<string, unknown>,
  keys: readonly K[],
  nonEmpty = false,
): Partial<Record<K, string>> {
  const out: Partial<Record<K, string>> = {};
  for (const k of keys) {
    const v = src[k];
    if (typeof v === 'string' && (!nonEmpty || v.trim().length > 0)) out[k] = v;
  }
  return out;
}

/** Returns true when playback state has a real stream URL or matching resolved playback info. */
export function hasPlayableSource(
  state: Pick<PlaybackState, 'item' | 'streamUrl'>,
  info?: Pick<PlaybackInfoResult, 'itemId' | 'streamUrl'> | null,
): boolean {
  if (!state.item) return false;
  if (typeof state.streamUrl === 'string' && state.streamUrl.trim().length > 0) return true;
  return Boolean(
    info &&
      info.itemId === state.item.id &&
      typeof info.streamUrl === 'string' &&
      info.streamUrl.trim().length > 0,
  );
}

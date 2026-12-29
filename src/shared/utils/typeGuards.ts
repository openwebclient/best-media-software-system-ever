import type { PlaybackInfoResult } from '@openwebclient/backend-contract';
import { isRecord } from '@openwebclient/core';
import type { PlaybackState } from '@openwebclient/media-core';

export {
  isRecord,
  pickStrings,
  safeJsonParse,
  toRecordArray,
  toStringRecord,
} from '@openwebclient/core';

/** Reads an optional string field from an unknown record. */
export const readOptString = (obj: unknown, key: string): string | undefined =>
  (isRecord(obj) && typeof obj[key] === 'string' ? obj[key] : undefined);

/** Reads an optional finite number field from an unknown record. */
export const readOptNumber = (obj: unknown, key: string): number | undefined =>
  (isRecord(obj) && typeof obj[key] === 'number' && Number.isFinite(obj[key]) ? obj[key] : undefined);

/** Returns true when playback state has a real stream URL or matching resolved playback info. */
export const hasPlayableSource = (
  state: Pick<PlaybackState, 'item' | 'streamUrl'>,
  info?: Pick<PlaybackInfoResult, 'itemId' | 'streamUrl'> | null,
): boolean => {
  if (!state.item) return false;
  if (typeof state.streamUrl === 'string' && state.streamUrl.trim().length > 0) return true;
  return Boolean(
    info &&
      info.itemId === state.item.id &&
      typeof info.streamUrl === 'string' &&
      info.streamUrl.trim().length > 0,
  );
};

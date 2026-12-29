import { DEFAULT_LIVE_CHANNELS, DEFAULT_SEED_ITEMS } from '@openwebclient/backend-contract';
import type { CarouselCardItem, ContentDetailsItem } from '@openwebclient/ui-catalog';
import { selectCatalogState, selectLiveTvState } from '#selectors';
import type { ComposerState } from '#types';
import { isRecord, pickStrings, toRecordArray } from '#utils';
import { resolveCatalogArtworkUrl } from '../../components/rendererPrimitives.ts';

/** Reads an optional string value safely. */
export const optStr = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

/** Converts a read-only object array into plain mutable records without unsafe casts. */
export const toRecordList = (list: ReadonlyArray<object>): Array<Record<string, unknown>> =>
  list.map((entry) => ({ ...entry }));

/** Deduplicates catalog items across hydrated rails, falling back to built-in seed items when sparse. */
export const collectSeedCatalog = (state: ComposerState): Array<Record<string, unknown>> => {
  const seen = new Set<string>();
  const out: Array<Record<string, unknown>> = [];
  for (const rail of selectCatalogState(state).rails) {
    for (const it of toRecordArray(rail['items'])) {
      const id = String(it['id'] ?? '');
      if (id && !seen.has(id)) { seen.add(id); out.push(it); }
    }
  }
  return out.length >= DEFAULT_SEED_ITEMS.length ? out : toRecordList(DEFAULT_SEED_ITEMS);
};

/** Converts a catalog record into a strict `CarouselCardItem`. */
export const toCatalogCard = (e: Record<string, unknown>): CarouselCardItem => {
  const id = String(e['id'] ?? ''), art = resolveCatalogArtworkUrl(id, e['backdropUrl'] ?? e['posterUrl'], e['artSlug']);
  return {
    id,
    title: String(e['title'] ?? ''),
    ...pickStrings(e, ['kind', 'rating', 'durationLabel']),
    ...(art !== undefined ? { posterUrl: art, backdropUrl: art } : {}),
  };
};

/** Validates an unknown catalog entry as a `ContentDetailsItem`. */
export const toContentDetailsItem = (raw: unknown): ContentDetailsItem | null => {
  if (!isRecord(raw)) return null;
  const id = String(raw['id'] ?? '');
  if (!id) return null;
  return { ...raw, id, title: typeof raw['title'] === 'string' ? raw['title'] : id };
};

const liveRecordToDetails = (rec: Record<string, unknown>, id: string, fallbackSyn: string): ContentDetailsItem => {
  const title = optStr(rec['title']) ?? optStr(rec['name']) ?? id;
  const nowPlaying = optStr(rec['nowPlaying']), nextUp = optStr(rec['nextUp']);
  const synopsis = optStr(rec['synopsis'])
    ?? (nowPlaying ? `Live: ${nowPlaying}${nextUp ? ` · Up next: ${nextUp}` : ''}` : fallbackSyn);
  return { id, title, kind: 'LIVE', synopsis, streamUrl: optStr(rec['streamUrl']), isLive: true };
};

/** Resolves a live TV channel or default IPTV preset into a `ContentDetailsItem`. */
export const findLiveChannelAsDetails = (state: ComposerState, id: string): ContentDetailsItem | null => {
  const fromStore = selectLiveTvState(state).channels.find((c) => String(c['id'] ?? '') === id);
  if (fromStore) return liveRecordToDetails(fromStore, id, 'Live IPTV channel.');

  const preset = DEFAULT_LIVE_CHANNELS.find((c) => String(c.id ?? '') === id);
  return preset && isRecord(preset) ? liveRecordToDetails(preset, String(preset['id'] ?? id), 'Live IPTV channel.') : null;
};

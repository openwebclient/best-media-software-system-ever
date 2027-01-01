import { DEFAULT_LIVE_CHANNELS, DEFAULT_SEED_ITEMS } from '@openwebclient/backend-mock';
import type { CarouselCardItem, ContentDetailsItem } from '@openwebclient/ui-catalog';
import { selectCatalogState, selectLiveTvState } from '#selectors';
import type { ComposerState } from '#types';
import { isRecord, pickStrings, toRecordArray } from '#utils';
import { resolveCatalogArtworkUrl } from '../../components/rendererPrimitives.ts';

/** Narrowed structural shape for catalog, seed, and live channel records. */
export type CatalogItemRecord = {
  readonly id?: string | number | undefined;
  readonly title?: string | undefined;
  readonly name?: string | undefined;
  readonly kind?: string | undefined;
  readonly rating?: string | undefined;
  readonly durationLabel?: string | undefined;
  readonly posterUrl?: string | undefined;
  readonly backdropUrl?: string | undefined;
  readonly artSlug?: string | undefined;
  readonly libraryId?: string | undefined;
  readonly genres?: ReadonlyArray<string> | undefined;
  readonly isLive?: boolean | undefined;
  readonly streamUrl?: string | undefined;
  readonly nowPlaying?: string | undefined;
  readonly nextUp?: string | undefined;
  readonly synopsis?: string | undefined;
  readonly year?: number | null | undefined;
  readonly runtimeSeconds?: number | undefined;
};

/** Reads an optional string value safely. */
export const optStr = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

/** Converts a read-only object array into plain mutable catalog item records without unsafe casts. */
export const toRecordList = (list: ReadonlyArray<object>): Array<CatalogItemRecord> =>
  list.map((entry) => ({ ...entry }));

/** Deduplicates catalog items across hydrated rails, falling back to built-in seed items when sparse. */
export const collectSeedCatalog = (state: ComposerState): Array<CatalogItemRecord> => {
  const seen = new Set<string>();
  const out: Array<CatalogItemRecord> = [];
  for (const rail of selectCatalogState(state).rails) {
    for (const it of toRecordArray(rail['items'])) {
      const id = String(it['id'] ?? '');
      if (id && !seen.has(id)) { seen.add(id); out.push({ ...it, id }); }
    }
  }
  return out.length >= DEFAULT_SEED_ITEMS.length ? out : toRecordList(DEFAULT_SEED_ITEMS);
};

/** Converts a catalog record into a strict `CarouselCardItem`. */
export const toCatalogCard = (e: CatalogItemRecord): CarouselCardItem => {
  const id = String(e.id ?? ''), art = resolveCatalogArtworkUrl(id, e.backdropUrl ?? e.posterUrl, e.artSlug);
  return {
    id,
    title: String(e.title ?? ''),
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

const liveRecordToDetails = (rec: CatalogItemRecord, id: string): ContentDetailsItem => {
  const title = optStr(rec.title) ?? optStr(rec.name) ?? id, np = optStr(rec.nowPlaying), nu = optStr(rec.nextUp);
  return {
    id, title, kind: 'LIVE', streamUrl: optStr(rec.streamUrl), isLive: true,
    synopsis: optStr(rec.synopsis) ?? (np ? `Live: ${np}${nu ? ` · Up next: ${nu}` : ''}` : 'Live IPTV channel.'),
  };
};

/** Resolves a live TV channel or default IPTV preset into a `ContentDetailsItem`. */
export const findLiveChannelAsDetails = (state: ComposerState, id: string): ContentDetailsItem | null => {
  const fromStore = selectLiveTvState(state).channels.find((c) => String(c['id'] ?? '') === id);
  if (fromStore) return liveRecordToDetails(fromStore, id);
  const preset = DEFAULT_LIVE_CHANNELS.find((c) => String(c.id ?? '') === id);
  return preset && isRecord(preset) ? liveRecordToDetails(preset, String(preset['id'] ?? id)) : null;
};

import type { HomeFeedResult, MediaItem } from '@openwebclient/backend-contract';
import type { ReactiveStore } from '@openwebclient/core';
import type { ComposerState, LibraryRecord, TargetConfig } from '#types';
import { isRecord } from '#utils';
import { parseSsrLibraries, parseSsrRails, parseSsrTargetConfig, toSsrMediaItem } from './ssrStateParsers.ts';

/** Serializable SSR state snapshot embedded on the server and hydrated into the client store. */
export interface SsrInitialStatePayload {
  readonly routePath: string;
  readonly backendMode: string;
  readonly targetConfig?: TargetConfig;
  readonly libraries?: LibraryRecord[];
  readonly catalog?: {
    readonly hero?: MediaItem | null;
    readonly rails?: HomeFeedResult['rails'];
    readonly selectedItem?: MediaItem | null;
  };
}

/** Minimal browser global shape exposing the SSR-injected initial state payload. */
export interface SsrRuntimeWindowLike {
  __OPENCLIENT_INITIAL_STATE__?: unknown;
}

const parseCatalog = (raw: unknown): SsrInitialStatePayload['catalog'] | undefined => {
  if (!isRecord(raw)) return undefined;
  const rails = parseSsrRails(raw['rails']);
  const hero = toSsrMediaItem(raw['hero']);
  const selectedItem = toSsrMediaItem(raw['selectedItem']);
  return {
    ...(raw['hero'] !== undefined ? { hero } : {}),
    ...(rails !== undefined ? { rails } : {}),
    ...(raw['selectedItem'] !== undefined ? { selectedItem } : {}),
  };
};

/**
 * Reads and validates the XSS-escaped `window.__OPENCLIENT_INITIAL_STATE__`
 * payload injected by `renderSsrDocument` on the server.
 */
export const readSsrInitialState = (
  runtimeGlobal: SsrRuntimeWindowLike | object | null | undefined =
    typeof window !== 'undefined' ? window : null,
): SsrInitialStatePayload | null => {
  if (!runtimeGlobal || typeof runtimeGlobal !== 'object') return null;

  const raw = Reflect.get(runtimeGlobal, '__OPENCLIENT_INITIAL_STATE__');
  if (!isRecord(raw) || typeof raw['routePath'] !== 'string') return null;

  const backendMode = typeof raw['backendMode'] === 'string' ? raw['backendMode'] : 'jellyfin';
  const targetConfig = parseSsrTargetConfig(raw['targetConfig']);
  const libraries = parseSsrLibraries(raw['libraries']);
  const catalog = parseCatalog(raw['catalog']);

  return {
    routePath: raw['routePath'],
    backendMode,
    ...(targetConfig !== undefined ? { targetConfig } : {}),
    ...(libraries !== undefined ? { libraries } : {}),
    ...(catalog !== undefined ? { catalog } : {}),
  };
};

/**
 * Pre-seeds the composer ReactiveStore from SSR-hydrated catalog and library
 * snapshots so the first interactive client paint renders immediately.
 */
export const applySsrInitialState = (
  store: ReactiveStore<ComposerState>,
  payload: SsrInitialStatePayload | null | undefined,
): boolean => {
  if (!payload) return false;

  const patch: Record<string, unknown> = {};
  if (payload.libraries) patch['libraries'] = payload.libraries;
  if (payload.catalog) {
    patch['catalog'] = {
      hero: payload.catalog.hero ?? null,
      rails: payload.catalog.rails ?? [],
      selectedItem: payload.catalog.selectedItem ?? payload.catalog.hero ?? null,
      searchResults: payload.catalog.rails?.[0]?.items ?? [],
      query: '',
    };
  }

  if (Object.keys(patch).length === 0) return false;
  store.dispatch('STATE/PATCH', patch);
  return true;
};

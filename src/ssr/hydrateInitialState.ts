import type { HomeFeedResult, MediaItem, ReactiveStore } from 'shared-browser-client-components';
import type { ComposerState, LibraryRecord, TargetConfig } from '../types.ts';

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseTargetConfig(raw: unknown): TargetConfig | undefined {
  if (!isRecord(raw) || typeof raw['targetId'] !== 'string') return undefined;
  const displayName = typeof raw['displayName'] === 'string' ? raw['displayName'] : raw['targetId'];
  const authMode = typeof raw['authMode'] === 'string' ? raw['authMode'] : undefined;
  const featureFlags = isRecord(raw['featureFlags']) ? raw['featureFlags'] : undefined;
  return {
    targetId: raw['targetId'],
    displayName,
    ...(authMode ? { authMode } : {}),
    ...(featureFlags ? { featureFlags } : {}),
  };
}

/**
 * Reads and validates the XSS-escaped `window.__OPENCLIENT_INITIAL_STATE__`
 * payload injected by `renderSsrDocument` on the server.
 */
export function readSsrInitialState(
  runtimeGlobal: SsrRuntimeWindowLike | object | null | undefined =
    typeof window !== 'undefined' ? window : null,
): SsrInitialStatePayload | null {
  if (!runtimeGlobal || typeof runtimeGlobal !== 'object') return null;

  const raw = Reflect.get(runtimeGlobal, '__OPENCLIENT_INITIAL_STATE__');
  if (!isRecord(raw) || typeof raw['routePath'] !== 'string') return null;

  const backendMode = typeof raw['backendMode'] === 'string' ? raw['backendMode'] : 'jellyfin';
  const targetConfig = parseTargetConfig(raw['targetConfig']);
  const libraries = Array.isArray(raw['libraries'])
    ? (raw['libraries'] as LibraryRecord[])
    : undefined;
  const catalog = isRecord(raw['catalog'])
    ? (raw['catalog'] as SsrInitialStatePayload['catalog'])
    : undefined;

  return {
    routePath: raw['routePath'],
    backendMode,
    targetConfig,
    libraries,
    catalog,
  };
}

/**
 * Pre-seeds the composer ReactiveStore from SSR-hydrated catalog and library
 * snapshots so the first interactive client paint renders immediately.
 */
export function applySsrInitialState(
  store: ReactiveStore<ComposerState>,
  payload: SsrInitialStatePayload | null | undefined,
): boolean {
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
  store.dispatch('STATE/PATCH', patch as Partial<ComposerState>);
  return true;
}

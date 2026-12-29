import type { ReactiveStore, TelemetryPipeline } from '@openwebclient/core';
import type { PlaybackEngine } from '@openwebclient/media-core';
import { selectPlaybackState, selectStoreState } from '#selectors';
import type { ComposerState, PlayerRouteHydrationResult } from '#types';
import { isRecord } from '#utils';

/** Dependencies required to hydrate playback state from a direct-loaded `/player/:id` route. */
export interface PlayerRouteHydrationDeps {
  store: ReactiveStore<ComposerState>;
  playback: PlaybackEngine;
  telemetry?: TelemetryPipeline | null;
  playItem: (itemId: string) => Promise<unknown>;
}

const markUnavailable = (
  deps: Pick<PlayerRouteHydrationDeps, 'store' | 'telemetry'>,
  itemId: string,
  code: string,
  message: string,
  reason: NonNullable<PlayerRouteHydrationResult['reason']>,
  retryable = false,
): PlayerRouteHydrationResult => {
  deps.store.dispatch('ERROR/SET', { code, category: 'media', message, retryable });
  deps.telemetry?.track('playback:route_unavailable', { itemId, code });
  return { ok: false, itemId, reason };
};

const clearActiveError = (store: ReactiveStore<ComposerState>): void => {
  if (selectStoreState(store).activeError) store.dispatch('ERROR/SET', null);
};

/** Resolves a direct-loaded player item ID through the backend and loads real playback state, or marks an explicit unavailable error. */
export const hydratePlayerRouteItem = async (
  deps: PlayerRouteHydrationDeps,
  rawItemId: string,
): Promise<PlayerRouteHydrationResult> => {
  const itemId = String(rawItemId ?? '').trim();
  if (!itemId) {
    return markUnavailable(deps, itemId, 'ERR_NOT_FOUND', 'Player unavailable: missing item ID.', 'empty-id');
  }

  const existing = selectPlaybackState(deps.playback);
  if (existing.item?.id === itemId && existing.streamUrl) {
    clearActiveError(deps.store);
    return { ok: true, itemId };
  }

  try {
    const result = await deps.playItem(itemId);
    if (result === null) {
      return markUnavailable(deps, itemId, 'ERR_NOT_FOUND', `Player unavailable: "${itemId}" was not found.`, 'not-found');
    }
    if (isRecord(result) && result['blocked'] === true) {
      if (result['reason'] === 'maturity-pin-required') {
        const item = isRecord(result['item']) ? result['item'] : null;
        const title = item && typeof item['title'] === 'string' ? item['title'] : itemId;
        return markUnavailable(deps, itemId, 'BEX-MATURED-CONTENT', `PIN required for "${title}".`, 'maturity-blocked');
      }
      return markUnavailable(deps, itemId, 'ERR_STREAM_UNAVAILABLE', `Player unavailable: no playable stream for "${itemId}".`, 'stream-unavailable');
    }

    const state = selectPlaybackState(deps.playback);
    if (state.item?.id !== itemId || !state.streamUrl) {
      return markUnavailable(deps, itemId, 'ERR_STREAM_UNAVAILABLE', `Player unavailable: no playable stream for "${itemId}".`, 'stream-unavailable');
    }
    clearActiveError(deps.store);
    deps.telemetry?.track('playback:route_hydrate', { itemId, playMethod: state.playMethod });
    return { ok: true, itemId };
  } catch (err: unknown) {
    deps.telemetry?.track('playback:route_error', { itemId, reason: err instanceof Error ? err.message : String(err) });
    return markUnavailable(deps, itemId, 'ERR_PLAYER_LOAD_FAILED', `Player unavailable: failed to load "${itemId}".`, 'load-failed', true);
  }
};

import type { ClientRouter } from '@build-once-spa/client-router';
import { readRawSeasons } from '@openwebclient/app-kit/catalog';
import { DEFAULT_LIVE_CHANNELS } from '@openwebclient/backend-mock';
import type { PlaybackInfoResult } from '@openwebclient/data-types';
import type { AccessibilityAnnouncer, ReactiveStore, TelemetryPipeline } from '@openwebclient/core/types';
import type { createAdBreakManager } from '@openwebclient/media-ads/adBreakManager';
import {
  resolveNetworkStream, type ParsedNetworkStream, type PlaybackEngine,
  type ResolveNetworkStreamOptions,
} from '@openwebclient/media-core';
import { selectCatalogState, selectLiveTvState } from '#selectors';
import {
  STORE_ACTIONS,
  WELL_KNOWN_LIBRARY_ID,
  isLiveTvLibrary,
  type ComposedBackendAdapter,
  type ComposerState,
  type LibraryRecord,
} from '#types';
import { isRecord, readOptString, toRecordArray } from '#utils';

/** Shared store-patch, notification, and telemetry helpers for media action controllers. */
export const createControllerHelpers = (
  backend: Pick<ComposedBackendAdapter, 'id'>,
  store: ReactiveStore<ComposerState>,
  telemetry?: TelemetryPipeline | null,
) => ({
  notify: (message: string): void => { store.dispatch(STORE_ACTIONS.NOTIFICATION_PUSH, { message }); },
  patch: (data: Record<string, unknown>): void => { store.dispatch(STORE_ACTIONS.STATE_PATCH, data); },
  track: (event: string, data: Record<string, unknown> = {}): void => { telemetry?.track(event, { ...data, backendId: backend.id }); },
});

/** Extracts optional `sessionToken` and `playSessionId` fields from resolved playback info. */
export const playbackSessionTokens = (info: PlaybackInfoResult | null | undefined): { sessionToken?: string; playSessionId?: string | null } => ({
  ...(info?.sessionToken !== undefined ? { sessionToken: info.sessionToken } : {}),
  ...(info?.playSessionId !== undefined ? { playSessionId: info.playSessionId } : {}),
});

/** Result returned by `app.playNetworkUrl()` for VLC network streams and YouTube URLs. */
export interface PlayNetworkUrlResult { resolved: ParsedNetworkStream; blocked: boolean; reason?: string; }

/** Dependencies required to resolve and launch arbitrary VLC or YouTube network stream URLs. */
export interface NetworkPlaybackDeps {
  store: ReactiveStore<ComposerState>; router: ClientRouter; telemetry: TelemetryPipeline;
  announcer: AccessibilityAnnouncer; playback: PlaybackEngine; onPlaybackInfo?: (info: PlaybackInfoResult) => void;
}

const MATURE_RATINGS = new Set(['TV-MA', 'R', 'NC-17', '18+']);

export const isMatureRatingBlocked = (isKidsProfile: boolean | undefined, rating: unknown, maturityUnlocked: boolean | undefined): boolean =>
  Boolean(isKidsProfile) && MATURE_RATINGS.has(String(rating || '').toUpperCase()) && !maturityUnlocked;

export const startInitialAdPod = (
  playbackInfo: PlaybackInfoResult | null | undefined,
  adBreakManager: ReturnType<typeof createAdBreakManager> | null | undefined,
): void => {
  const rawPod: unknown = playbackInfo?.adBreaks?.[0];
  if (!isRecord(rawPod) || !adBreakManager?.startPod) return;
  const rawId = readOptString(rawPod, 'id') ?? '', dur = typeof rawPod['durationSec'] === 'number' ? rawPod['durationSec'] : 15;
  const ads = toRecordArray(rawPod['ads']).flatMap((a) => typeof a['id'] === 'string' && typeof a['durationSec'] === 'number' ? [{ id: a['id'], durationSec: a['durationSec'] }] : []);
  adBreakManager.startPod({ id: rawId || 'pod-preroll', ads: ads.length > 0 ? ads : [{ id: rawId || 'ad-1', durationSec: dur }] });
};

/** Resolves any VLC-compatible network link or YouTube URL and loads it into the composer's playback state machine. */
export const createPlayNetworkUrlAction = ({ store, router, telemetry, announcer, playback, onPlaybackInfo }: NetworkPlaybackDeps) => {
  return async (rawUrl: string, options: ResolveNetworkStreamOptions & { title?: string; isLive?: boolean } = {}): Promise<PlayNetworkUrlResult> => {
    const resolved = resolveNetworkStream(rawUrl, options);
    if (resolved.requiresGateway) {
      store.dispatch(STORE_ACTIONS.NOTIFICATION_PUSH, { message: resolved.gatewayGuidance ?? `Protocol ${resolved.protocol}:// requires a remux gateway.` });
      telemetry.track('playback:network_gateway_required', { protocol: resolved.protocol, strategy: resolved.strategy });
      return { resolved, blocked: true, reason: 'remux-gateway-required' };
    }

    const label = options.title?.trim() || (resolved.youtube ? `YouTube (${resolved.youtube.videoId})` : resolved.rawUrl);
    const itemId = resolved.youtube ? `yt-${resolved.youtube.videoId}` : `net-${resolved.protocol}`;
    const streamUrl = resolved.playableUrl ?? resolved.rawUrl, isLive = Boolean(options.isLive ?? resolved.isLive);
    const item = { id: itemId, title: label, kind: isLive ? 'LIVE' : 'VIDEO', isLive, streamUrl, synopsis: isLive ? 'Live HLS broadcast stream.' : resolved.rawUrl };

    const playbackInfo: PlaybackInfoResult = {
      itemId, streamUrl, format: resolved.format,
      playMethod: resolved.strategy === 'remux-gateway' ? 'RemuxGateway' : 'DirectStream',
      audioTracks: ['Default'], subtitleTracks: ['off'], skipSegments: [], trickplayCues: [], adBreaks: [],
    };
    onPlaybackInfo?.(playbackInfo);
    playback.load(item, { playbackInfo });
    store.dispatch('HISTORY/RECORD', item);

    telemetry.track('playback:network_start', { protocol: resolved.protocol, strategy: resolved.strategy, format: resolved.format });
    announcer.announce(`Stream: ${label}`);
    router.navigate(`/player/${encodeURIComponent(itemId)}`);
    return { resolved, blocked: false };
  };
};

/** Resolves all catalog or live-channel items belonging to a media library collection. */
export const resolveLibraryCollectionItems = async (
  backend: ComposedBackendAdapter,
  state: ComposerState,
  lib: LibraryRecord,
): Promise<Array<Record<string, unknown>>> => {
  if (isLiveTvLibrary(lib)) {
    const ch = selectLiveTvState(state).channels;
    return ch.length > 0 ? ch : DEFAULT_LIVE_CHANNELS.map((c) => ({ ...c }));
  }

  if (typeof backend.catalog.browse === 'function') {
    const res = await backend.catalog.browse({ libraryId: lib.id });
    return Array.isArray(res?.items) ? res.items : [];
  }

  const seen = new Set<string>(), out: Array<Record<string, unknown>> = [];
  for (const rail of selectCatalogState(state).rails) {
    for (const it of toRecordArray(rail['items'])) {
      const id = String(it['id'] ?? '');
      if (id && !seen.has(id) && (lib.id === WELL_KNOWN_LIBRARY_ID.ALL || it['libraryId'] === lib.id)) { seen.add(id); out.push(it); }
    }
  }
  return out;
};

/** Normalizes raw season entries into `{ id, title }` objects for episode selector rendering. */
export const normalizeSeasonList = (raw: unknown): Array<{ id: string; title: string }> =>
  Array.isArray(raw) ? readRawSeasons({ seasons: raw }) : [];

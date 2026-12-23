import {
  DEFAULT_LIVE_CHANNELS, resolveNetworkStream, type AccessibilityAnnouncer, type ClientRouter, type ParsedNetworkStream,
  type PlaybackEngine, type PlaybackInfoResult, type ReactiveStore, type ResolveNetworkStreamOptions,
  type TelemetryPipeline, type createAdBreakManager,
} from 'shared-browser-client-components';
import { selectCatalogState, selectLiveTvState } from '../selectors/index.ts';
import type { ComposedBackendAdapter, ComposerState, LibraryRecord } from '../types.ts';

/** Result returned by `app.playNetworkUrl()` for VLC network streams and YouTube URLs. */
export interface PlayNetworkUrlResult { resolved: ParsedNetworkStream; blocked: boolean; reason?: string; }

/** Dependencies required to resolve and launch arbitrary VLC or YouTube network stream URLs. */
export interface NetworkPlaybackDeps {
  store: ReactiveStore<ComposerState>; router: ClientRouter; telemetry: TelemetryPipeline;
  announcer: AccessibilityAnnouncer; playback: PlaybackEngine; onPlaybackInfo?: (info: PlaybackInfoResult) => void;
}

const MATURE_RATINGS = new Set(['TV-MA', 'R', 'NC-17', '18+']);

export function isMatureRatingBlocked(isKidsProfile: boolean | undefined, rating: unknown, maturityUnlocked: boolean | undefined): boolean {
  return Boolean(isKidsProfile) && MATURE_RATINGS.has(String(rating || '').toUpperCase()) && !maturityUnlocked;
}

export function startInitialAdPod(
  playbackInfo: PlaybackInfoResult | null | undefined,
  adBreakManager: ReturnType<typeof createAdBreakManager> | null | undefined,
): void {
  if (!Array.isArray(playbackInfo?.adBreaks) || playbackInfo.adBreaks.length === 0 || !adBreakManager?.startPod) return;
  const pod = playbackInfo.adBreaks[0] as { id?: string; durationSec?: number; ads?: Array<{ id: string; durationSec: number }> };
  adBreakManager.startPod(
    Array.isArray(pod?.ads) && pod.ads.length > 0
      ? { id: pod.id || 'pod-preroll', ads: pod.ads }
      : { id: pod?.id || 'pod-preroll', ads: [{ id: pod?.id || 'ad-1', durationSec: pod?.durationSec || 15 }] },
  );
}

/** Resolves any VLC-compatible network link or YouTube URL and loads it into the composer's playback state machine. */
export function createPlayNetworkUrlAction({ store, router, telemetry, announcer, playback, onPlaybackInfo }: NetworkPlaybackDeps) {
  return async function playNetworkUrl(rawUrl: string, options: ResolveNetworkStreamOptions & { title?: string; isLive?: boolean } = {}): Promise<PlayNetworkUrlResult> {
    const resolved = resolveNetworkStream(rawUrl, options);
    if (resolved.requiresGateway) {
      store.dispatch('NOTIFICATION/PUSH', { message: resolved.gatewayGuidance ?? `Protocol ${resolved.protocol}:// requires a remux gateway.` });
      telemetry.track('playback:network_gateway_required', { protocol: resolved.protocol, strategy: resolved.strategy });
      return { resolved, blocked: true, reason: 'remux-gateway-required' };
    }

    const label = options.title?.trim() || (resolved.youtube ? `YouTube (${resolved.youtube.videoId})` : resolved.rawUrl);
    const itemId = resolved.youtube ? `yt-${resolved.youtube.videoId}` : `net-${resolved.protocol}`;
    const streamUrl = resolved.playableUrl ?? resolved.rawUrl;
    const isLive = Boolean(options.isLive ?? resolved.isLive);
    const synopsis = isLive ? 'Live HLS broadcast stream.' : resolved.rawUrl;
    const playbackInfo: PlaybackInfoResult = {
      itemId, streamUrl, format: resolved.format,
      playMethod: resolved.strategy === 'remux-gateway' ? 'RemuxGateway' : 'DirectStream',
      audioTracks: ['Default'], subtitleTracks: ['off'], skipSegments: [], trickplayCues: [], adBreaks: [],
    };

    onPlaybackInfo?.(playbackInfo);
    playback.load({ id: itemId, title: label, kind: isLive ? 'LIVE' : 'VIDEO', isLive, streamUrl, synopsis }, { playbackInfo });
    store.dispatch('HISTORY/RECORD', { id: itemId, title: label, kind: isLive ? 'LIVE' : 'VIDEO', isLive, streamUrl, synopsis });

    telemetry.track('playback:network_start', { protocol: resolved.protocol, strategy: resolved.strategy, format: resolved.format });
    announcer.announce(`Opening network stream ${label}`);
    router.navigate(`/watch/${encodeURIComponent(itemId)}`);
    return { resolved, blocked: false };
  };
}

/** Resolves all catalog or live-channel items belonging to a media library collection. */
export async function resolveLibraryCollectionItems(
  backend: ComposedBackendAdapter,
  state: ComposerState,
  lib: LibraryRecord,
): Promise<Array<Record<string, unknown>>> {
  if (lib.id === 'lib-livetv' || lib.kind === 'livetv') {
    const ch = selectLiveTvState(state).channels;
    return ch.length > 0 ? ch : DEFAULT_LIVE_CHANNELS.map((c) => ({ ...c }));
  }

  if (typeof backend.catalog.browse === 'function') {
    const res = await backend.catalog.browse({ libraryId: lib.id });
    return Array.isArray(res?.items) ? res.items : [];
  }

  const seen = new Set<string>();
  const out: Array<Record<string, unknown>> = [];
  for (const rail of selectCatalogState(state).rails) {
    const rawItems = Array.isArray(rail['items']) ? (rail['items'] as Array<Record<string, unknown>>) : [];
    for (const it of rawItems) {
      const id = String(it['id'] ?? '');
      if (id && !seen.has(id) && (lib.id === 'all' || it['libraryId'] === lib.id)) { seen.add(id); out.push(it); }
    }
  }
  return out;
}

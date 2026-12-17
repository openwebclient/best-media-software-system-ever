import {
  resolveNetworkStream,
  type ParsedNetworkStream,
  type PlaybackEngine,
  type PlaybackInfoResult,
  type ReactiveStore,
  type ResolveNetworkStreamOptions,
  type TelemetryPipeline,
  type AccessibilityAnnouncer,
  type ClientRouter,
} from 'shared-browser-client-components';
import type { ComposerState } from '../types.ts';

/** Result returned by `app.playNetworkUrl()` for VLC network streams and YouTube URLs. */
export interface PlayNetworkUrlResult {
  resolved: ParsedNetworkStream;
  blocked: boolean;
  reason?: string;
}

/** Dependencies required to resolve and launch arbitrary VLC or YouTube network stream URLs. */
export interface NetworkPlaybackDeps {
  store: ReactiveStore<ComposerState>;
  router: ClientRouter;
  telemetry: TelemetryPipeline;
  announcer: AccessibilityAnnouncer;
  playback: PlaybackEngine;
  onPlaybackInfo?: (info: PlaybackInfoResult) => void;
}

/**
 * Resolves any VLC-compatible network link or YouTube URL and loads it into the composer's
 * playback state machine, surfacing actionable gateway diagnostics when a raw socket protocol
 * (`rtsp://`, `rtmp://`, `srt://`, `udp://`, `smb://`) lacks a configured remux gateway.
 */
export function createPlayNetworkUrlAction({
  store,
  router,
  telemetry,
  announcer,
  playback,
  onPlaybackInfo,
}: NetworkPlaybackDeps) {
  return async function playNetworkUrl(
    rawUrl: string,
    options: ResolveNetworkStreamOptions & { title?: string; isLive?: boolean } = {},
  ): Promise<PlayNetworkUrlResult> {
    const resolved = resolveNetworkStream(rawUrl, options);

    if (resolved.requiresGateway) {
      store.dispatch('NOTIFICATION/PUSH', {
        message: resolved.gatewayGuidance ?? `Protocol ${resolved.protocol}:// requires a remux gateway.`,
      });
      telemetry.track('playback:network_gateway_required', {
        protocol: resolved.protocol,
        strategy: resolved.strategy,
      });

      return { resolved, blocked: true, reason: 'remux-gateway-required' };
    }

    const label = options.title?.trim()
      || (resolved.youtube ? `YouTube (${resolved.youtube.videoId})` : resolved.rawUrl);
    const itemId = resolved.youtube ? `yt-${resolved.youtube.videoId}` : `net-${resolved.protocol}`;
    const playMethod = resolved.strategy === 'remux-gateway' ? 'RemuxGateway' : 'DirectStream';

    const streamUrl = resolved.playableUrl ?? resolved.rawUrl;
    const isLive = Boolean(options.isLive ?? resolved.isLive);

    const playbackInfo: PlaybackInfoResult = {
      itemId,
      streamUrl,
      format: resolved.format,
      playMethod,
      audioTracks: ['en-US'],
      subtitleTracks: ['off', 'en-US'],
      skipSegments: [],
      trickplayCues: [],
      adBreaks: [],
    };

    onPlaybackInfo?.(playbackInfo);

    playback.load(
      {
        id: itemId,
        title: label,
        kind: 'VIDEO',
        isLive,
        streamUrl,
      },
      { playbackInfo },
    );

    store.dispatch('HISTORY/RECORD', { id: itemId, title: label });
    telemetry.track('playback:network_start', {
      protocol: resolved.protocol,
      strategy: resolved.strategy,
      format: resolved.format,
    });
    announcer.announce(`Opening network stream ${label}`);
    router.navigate(`/watch/${encodeURIComponent(itemId)}`);

    return { resolved, blocked: false };
  };
}

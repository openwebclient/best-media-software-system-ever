import {
  resolveNetworkStream,
  type ParsedNetworkStream,
  type PlaybackEngine,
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
}: NetworkPlaybackDeps) {
  return async function playNetworkUrl(
    rawUrl: string,
    options: ResolveNetworkStreamOptions & { title?: string } = {},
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

    playback.load(
      {
        id: itemId,
        title: label,
        kind: 'VIDEO',
        isLive: resolved.isLive,
        streamUrl: resolved.playableUrl ?? resolved.rawUrl,
      },
      {
        playbackInfo: {
          streamUrl: resolved.playableUrl ?? resolved.rawUrl,
          format: resolved.format,
          playMethod,
        },
      },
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

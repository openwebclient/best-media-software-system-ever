import {
  createPlayerTrackBridge,
  PLAYER_TRACK_KIND,
  type PlayerTrackKind,
  type TrackCoordinatorEngineLike,
} from '@openwebclient/app-kit/player';
import { selectPlaybackState } from '#selectors';
import type { ComposerApp, PlaybackInfoWithSubtitles, PlaybackSubtitleTrackDescriptor } from '#types';
import { isRecord } from '#utils';

const subtitleLabel = (track: PlaybackSubtitleTrackDescriptor): string =>
  track.label ?? track.id ?? track.language ?? '';

/** Switches active subtitle or audio track via `@openwebclient/app-kit/player`'s `createPlayerTrackBridge`. */
export const switchPlayerTrack = async (
  app: ComposerApp,
  rootContainer: EventTarget,
  kind: PlayerTrackKind,
  id: string,
): Promise<void> => {
  const pb = app.playback;
  const cur = selectPlaybackState(pb);
  const info = app.getLastPlaybackInfo?.();

  const query: unknown = Reflect.get(rootContainer, 'querySelector');
  const el: unknown = typeof query === 'function' ? Reflect.apply(query, rootContainer, ['sbc-video-player']) : null;
  const loadMedia: unknown = isRecord(el) ? el['loadMedia'] : null;
  const hasEl = typeof loadMedia === 'function';

  const load = (nextInfo: PlaybackInfoWithSubtitles, extra: Record<string, unknown>) =>
    hasEl
      ? Reflect.apply(loadMedia, el, [{
          streamUrl: nextInfo.streamUrl,
          format: nextInfo.format || 'dash',
          drm: nextInfo.drm || null,
          deviceContext: app.deviceContext,
          eventBus: app.eventBus,
          autoplay: true,
          subtitlesUrl: nextInfo.subtitlesUrl ?? null,
          subtitleRequiresServerBurnIn: Boolean(nextInfo.subtitleRequiresServerBurnIn),
          ...extra,
        }])
      : null;

  const subs = [...(info?.subtitleTrackDescriptors ?? []), ...(info?.subtitleTracks ?? [])].filter(
    (t): t is PlaybackSubtitleTrackDescriptor => isRecord(t),
  );
  const activeItem = cur.item;

  const bridge = createPlayerTrackBridge({
    getPlayer: (): TrackCoordinatorEngineLike => ({
      ...pb,
      getState: () => ({ ...cur, playMethod: info?.playMethod ?? 'DirectPlay' }),
      load: () => {},
    }),
    ...(activeItem
      ? {
          getActivePlayingItem: () => ({
            ...activeItem,
            streamUrl: info?.streamUrl ?? '',
            streamFormat: info?.format ?? 'dash',
          }),
        }
      : {}),
    lowMemoryMode: app.deviceContext.playbackProfile.lowMemoryMode,
    initialAudioDescriptors: (info?.audioTracks ?? []).map((label, index) => ({
      id: String(index),
      language: '',
      label,
      switchMode: info?.mediaSourceId || hasEl ? 'server-renegotiate' : 'in-band',
    })),
    initialSubtitleDescriptors: subs.map((t) => ({
      id: t.requiresServerBurnIn && typeof t.index === 'number' ? String(t.index) : '',
      language: '',
      label: subtitleLabel(t),
      ...(t.requiresServerBurnIn
        ? { switchMode: 'server-renegotiate' as const }
        : {
            ...(t.deliveryUrl ? { url: t.deliveryUrl } : {}),
            ...(t.fallbackUrls?.length ? { fallbackUrls: t.fallbackUrls } : {}),
            ...(t.codec ? { codec: t.codec } : {}),
          }),
      ...(info?.subtitleRequiresServerBurnIn ? { burnedIn: true } : {}),
    })),
    onSidecarSubtitle: async (route) => {
      if (!info?.streamUrl || (!route.assSubtitleUrl && !route.subtitlesUrl)) return;
      await load(
        info,
        route.assSubtitleUrl
          ? { assSubtitleUrl: route.assSubtitleUrl }
          : { subtitlesUrl: route.subtitlesUrl, subtitleFallbackUrls: [...route.subtitleFallbackUrls] },
      );
    },
    resolvePlaybackStream: async (item, opts = {}) => {
      const next: PlaybackInfoWithSubtitles = await app.backend.playback.resolvePlaybackInfo(item.id, {
        lowMemoryMode: Boolean(opts.lowMemoryMode),
        startTimeSec: typeof opts.startTimeSec === 'number' ? opts.startTimeSec : cur.positionSec,
        ...(typeof opts.audioStreamIndex === 'number' ? { audioStreamIndex: opts.audioStreamIndex } : {}),
        ...(typeof opts.subtitleStreamIndex === 'number' ? { subtitleStreamIndex: opts.subtitleStreamIndex } : {}),
      });
      if (next?.streamUrl) {
        pb.load(cur.item ?? item, { playbackInfo: next });
        await load(next, {});
      }
      return null;
    },
  });

  const match =
    kind === PLAYER_TRACK_KIND.SUBTITLE
      ? subs.find((t) => t.id === id || t.label === id || t.language === id || String(t.index) === id)
      : undefined;
  await bridge.switchTrack(kind, match ? subtitleLabel(match) : id);
};

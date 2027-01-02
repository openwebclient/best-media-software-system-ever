import {
  createPlayerTrackBridge,
  PLAYER_TRACK_KIND,
  type PlayerTrackKind,
  type TrackCoordinatorEngineLike,
} from '@openwebclient/app-kit/player';
import { selectPlaybackState } from '#selectors';
import type { ComposerApp, PlaybackAudioTrackDescriptor, PlaybackInfoWithSubtitles, PlaybackSubtitleTrackDescriptor } from '#types';
import { isRecord } from '#utils';

type TrackDesc = PlaybackAudioTrackDescriptor | PlaybackSubtitleTrackDescriptor;
const trackLabel = (t: TrackDesc): string => t.displayTitle ?? t.label ?? t.id ?? t.language ?? '';
const matchTrack = <T extends TrackDesc>(list: ReadonlyArray<T>, id: string): T | undefined =>
  list.find((t) => t.id === id || t.label === id || t.displayTitle === id || t.language === id || String(t.index) === id);

const clearPlayerSubtitles = (el: unknown): void => {
  if (!isRecord(el)) return;
  const loadSub: unknown = el['loadSubtitleTrack'];
  if (typeof loadSub === 'function') Reflect.apply(loadSub, el, [null]);
  el['_cues'] = [];

  const bridge: unknown = el['assBridge'] ?? el['_assBridge'];
  if (isRecord(bridge) && typeof bridge['destroy'] === 'function') Reflect.apply(bridge['destroy'], bridge, []);
  el['assBridge'] = null;
  el['_assBridge'] = null;
  el['activeCaption'] = '';
  if (isRecord(el['playerState'])) el['playerState'] = { ...el['playerState'], subtitleTrack: 'off' };
};

/** Switches active subtitle or audio track via `@openwebclient/app-kit/player`'s `createPlayerTrackBridge`. */
export const switchPlayerTrack = async (app: ComposerApp, rootContainer: EventTarget, kind: PlayerTrackKind, id: string): Promise<void> => {
  const pb = app.playback, cur = selectPlaybackState(pb), info = app.getLastPlaybackInfo?.();
  const query: unknown = Reflect.get(rootContainer, 'querySelector');
  const el: unknown = typeof query === 'function' ? Reflect.apply(query, rootContainer, ['sbc-video-player']) : null;
  const loadMedia: unknown = isRecord(el) ? el['loadMedia'] : null;
  const hasEl = typeof loadMedia === 'function';

  if (kind === PLAYER_TRACK_KIND.SUBTITLE && (id === 'off' || !id) && !info?.subtitleRequiresServerBurnIn) {
    clearPlayerSubtitles(el);
    Reflect.apply(Reflect.get(pb, 'selectSubtitleTrack') ?? Reflect.get(pb, 'setSubtitleTrack') ?? (() => {}), pb, ['off']);
    return;
  }

  const load = (nextInfo: PlaybackInfoWithSubtitles, extra: Record<string, unknown>) =>
    hasEl
      ? Reflect.apply(loadMedia, el, [{
          streamUrl: nextInfo.streamUrl, format: nextInfo.format || 'dash', drm: nextInfo.drm || null,
          deviceContext: app.deviceContext, eventBus: app.eventBus, autoplay: true,
          subtitlesUrl: nextInfo.subtitlesUrl ?? null, subtitleRequiresServerBurnIn: Boolean(nextInfo.subtitleRequiresServerBurnIn),
          ...extra,
        }])
      : null;

  const subs = [...(info?.subtitleTrackDescriptors ?? []), ...(info?.subtitleTracks ?? [])].filter((t): t is PlaybackSubtitleTrackDescriptor => isRecord(t));
  const audioDescs = (info?.audioTrackDescriptors ?? []).filter((t): t is PlaybackAudioTrackDescriptor => isRecord(t));
  const activeItem = cur.item;

  const bridge = createPlayerTrackBridge({
    getPlayer: (): TrackCoordinatorEngineLike => ({ ...pb, getState: () => ({ ...cur, playMethod: info?.playMethod ?? 'DirectPlay' }), load: () => {} }),
    ...(activeItem ? { getActivePlayingItem: () => ({ ...activeItem, streamUrl: info?.streamUrl ?? '', streamFormat: info?.format ?? 'dash' }) } : {}),
    lowMemoryMode: app.deviceContext.playbackProfile.lowMemoryMode,
    initialAudioDescriptors: audioDescs.length > 0
      ? audioDescs.map((t, i) => ({ id: typeof t.index === 'number' ? String(t.index) : (t.id ?? String(i)), language: t.language ?? '', label: trackLabel(t), switchMode: info?.mediaSourceId || hasEl ? 'server-renegotiate' : 'in-band' }))
      : (info?.audioTracks ?? []).map((label, index) => ({ id: String(index), language: '', label, switchMode: info?.mediaSourceId || hasEl ? 'server-renegotiate' : 'in-band' })),
    initialSubtitleDescriptors: subs.map((t) => ({
      id: typeof t.index === 'number' ? String(t.index) : (t.id ?? ''),
      language: t.language ?? '',
      label: trackLabel(t),
      ...(t.requiresServerBurnIn
        ? { switchMode: 'server-renegotiate' as const }
        : { ...(t.deliveryUrl ? { url: t.deliveryUrl } : {}), ...(t.fallbackUrls?.length ? { fallbackUrls: t.fallbackUrls } : {}), ...(t.codec ? { codec: t.codec } : {}) }),
      ...(info?.subtitleRequiresServerBurnIn ? { burnedIn: true } : {}),
    })),
    onSidecarSubtitle: async (route) => {
      if (!info?.streamUrl || (!route.assSubtitleUrl && !route.subtitlesUrl)) return;
      await load(info, route.assSubtitleUrl ? { assSubtitleUrl: route.assSubtitleUrl } : { subtitlesUrl: route.subtitlesUrl, subtitleFallbackUrls: [...route.subtitleFallbackUrls] });
    },
    resolvePlaybackStream: async (item, opts = {}) => {
      const next: PlaybackInfoWithSubtitles = await app.backend.playback.resolvePlaybackInfo(item.id, {
        lowMemoryMode: Boolean(opts.lowMemoryMode),
        startTimeSec: typeof opts.startTimeSec === 'number' ? opts.startTimeSec : cur.positionSec,
        ...(typeof opts.audioStreamIndex === 'number' ? { audioStreamIndex: opts.audioStreamIndex } : {}),
        ...(typeof opts.subtitleStreamIndex === 'number' ? { subtitleStreamIndex: opts.subtitleStreamIndex } : {}),
      });
      if (next?.streamUrl) {
        app.setLastPlaybackInfo?.(next);
        if (isRecord(el)) Reflect.set(el, '__loadedStreamUrl', next.streamUrl);
        pb.load(cur.item ?? item, { playbackInfo: next });
        await load(next, {});
      }
      return null;
    },
  });

  const match = kind === PLAYER_TRACK_KIND.SUBTITLE ? matchTrack(subs, id) : matchTrack(audioDescs, id);
  await bridge.switchTrack(kind, match ? trackLabel(match) : id);
};

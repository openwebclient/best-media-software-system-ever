import { teardownAmbientVideo } from '@openwebclient/ui-kit';
import { selectPlaybackState } from '#selectors';
import type { ComposerApp, ComposerState } from '#types';
import { hasPlayableSource } from '#utils';
import type { PlayerMountContext } from "#types";
import { mountEl, renderPanelHeader } from '../../components/rendererPrimitives.ts';
import { toErrorScreenInfo } from '../../components/errorScreenInfo.ts';

/** Pauses and releases any mounted `<video>` / `<audio>` preview elements inside a view host container. */
export const teardownHostVideos = (viewHost: HTMLElement | null | undefined): void => {
  if (!viewHost) return;

  teardownAmbientVideo(viewHost, 'video, audio');
  viewHost.querySelectorAll?.('sbc-hero').forEach((hero) => {
    if (hero.shadowRoot) teardownAmbientVideo(hero.shadowRoot, 'video, audio');
  });
};

/** Stops any playing HTMLMediaElement inside a player component and tears it down cleanly. */
export const teardownPlayerContext = (
  playerContext: PlayerMountContext,
  app: Pick<ComposerApp, 'stopPlayback'>,
): void => {
  const el = playerContext.el;
  if (!el) return;

  const parent = el.parentElement ?? null;
  playerContext.el = null;
  playerContext.loadedStreamUrl = null;

  const maybeStop: unknown = Reflect.get(el, 'stop');
  if (typeof maybeStop === 'function') Reflect.apply(maybeStop, el, []);
  teardownAmbientVideo(el.shadowRoot, 'video, audio');
  el.remove?.();

  if (parent) {
    parent.innerHTML = '';
    parent.removeAttribute?.('data-mounted-view');
  }

  void app.stopPlayback?.();
};

/** Renders and keeps the persistent `<sbc-video-player>` instance synchronized with playback state. */
export const renderPlayerView = (
  app: ComposerApp,
  state: ComposerState,
  viewHost: HTMLElement,
  playerContext: PlayerMountContext,
): boolean => {
  const pbInfo = app.getLastPlaybackInfo?.();
  const pbState = selectPlaybackState(app.playback);
  const errorInfo = state.activeError ? toErrorScreenInfo(state.activeError, '') : null;
  let mountedNew = false;

  if (errorInfo) {
    if (playerContext.el) teardownPlayerContext(playerContext, app);
    teardownHostVideos(viewHost);
    viewHost.innerHTML = '';
    viewHost.setAttribute?.('data-mounted-view', 'player-error');
    mountEl(viewHost, 'sbc-error-screen', { errorInfo });
    return true;
  }

  if (!playerContext.el || !viewHost.contains(playerContext.el)) {
    teardownHostVideos(viewHost);
    viewHost.innerHTML = '';
    viewHost.setAttribute?.('data-mounted-view', 'player');
    mountedNew = true;

    const heading = pbState.item?.title || 'Adaptive Video Player';
    const sub = pbState.item
      ? `${pbState.item.kind || 'MEDIA'} · ${(pbInfo?.format || 'ABR').toUpperCase()} — ${pbState.item.synopsis || 'Adaptive streaming.'}`
      : 'Adaptive HLS/DASH with WebVTT captions.';
    renderPanelHeader(viewHost, heading, sub);

    playerContext.el = mountEl(viewHost, 'sbc-video-player');
    playerContext.loadedStreamUrl = null;
  }

  const prev = playerContext.el.playerState;
  const hasSource = hasPlayableSource(pbState, pbInfo);
  const keep = Boolean(playerContext.loadedStreamUrl && (!pbInfo?.streamUrl || playerContext.loadedStreamUrl === pbInfo.streamUrl)) ? prev : null;
  const resolvedSubTracks = keep?.subtitleTracks?.length ? keep.subtitleTracks : pbState.subtitleTracks;
  const resolvedSubTrack = keep?.subtitleTracks && !resolvedSubTracks.includes(pbState.subtitleTrack) ? (keep.subtitleTrack || 'off') : pbState.subtitleTrack;

  playerContext.el.playerState = {
    ...pbState,
    status: !hasSource && pbState.status === 'playing' ? 'idle' : pbState.status,
    durationSec: keep?.durationSec && keep.durationSec > 0 && !pbState.isLive ? keep.durationSec : pbState.durationSec,
    audioTracks: keep?.audioTracks?.length ? keep.audioTracks : pbState.audioTracks,
    subtitleTracks: resolvedSubTracks,
    subtitleTrack: resolvedSubTrack,
    ...(typeof state.settings?.['autoplayNext'] === 'boolean'
      ? { autoplayNext: state.settings['autoplayNext'] }
      : typeof keep?.autoplayNext === 'boolean' ? { autoplayNext: keep.autoplayNext } : {}),
  };

  if (hasSource && pbInfo?.streamUrl && playerContext.loadedStreamUrl !== pbInfo.streamUrl) {
    playerContext.loadedStreamUrl = pbInfo.streamUrl;
    void playerContext.el.loadMedia({
      streamUrl: pbInfo.streamUrl,
      format: pbInfo.format || 'dash',
      drm: pbInfo.drm || null,
      deviceContext: app.deviceContext,
      eventBus: app.eventBus,
      subtitlesText: pbInfo.sampleSubtitlesVtt || null,
      assSubtitleUrl: pbInfo.assSubtitleUrl || null,
      fontAttachmentUrls: pbInfo.fontAttachmentUrls || [],
      skipSegments: pbInfo.skipSegments || [],
      autoSkipIntros: Boolean(state.settings?.['autoSkipIntros']),
      autoplay: true,
    });
  }

  return mountedNew;
};

import { readRawEpisodes, readRawSeasons } from '@openwebclient/app-kit/catalog';
import { APP_VIEW_ID } from '@openwebclient/app-kit/routing';
import { mergePlayerViewState, syncPlayerEpisodeDrawer } from '@openwebclient/app-kit/player';
import { teardownAmbientVideo } from '@openwebclient/ui-kit';
import type { LoadPlayerMediaOptions, PlayerViewState } from '@openwebclient/ui-player';
import { selectPlaybackState } from '#selectors';
import { PLAYBACK_STATUS, type ComposerApp, type ComposerState, type PlaybackAudioTrackDescriptor, type PlaybackSubtitleTrackDescriptor, type PlayerMountContext } from '#types';

type TrackInput = string | PlaybackAudioTrackDescriptor | PlaybackSubtitleTrackDescriptor;
const toTrackLabel = (t: TrackInput): string => (typeof t === 'string' ? t : t.displayTitle ?? t.label ?? t.language ?? t.id ?? '');

type ComposerLoadMediaOptions = LoadPlayerMediaOptions & {
  subtitleFallbackUrls?: ReadonlyArray<string>;
  subtitleRequiresServerBurnIn?: boolean;
  subtitleTracks?: ReadonlyArray<string>;
  audioTracks?: ReadonlyArray<string>;
};
import { hasPlayableSource } from '#utils';
import { mountEl, renderPanelHeader, toErrorScreenInfo } from '../../components/index.ts';

/** Pauses and releases any mounted `<video>` / `<audio>` preview elements inside a view host container. */
export const teardownHostVideos = (viewHost: HTMLElement | null | undefined): void => {
  if (!viewHost) return;
  teardownAmbientVideo(viewHost, 'video, audio');
  viewHost.querySelectorAll?.('sbc-hero').forEach((h) => { if (h.shadowRoot) teardownAmbientVideo(h.shadowRoot, 'video, audio'); });
};

/** Stops any playing HTMLMediaElement inside a player component and tears it down cleanly. */
export const teardownPlayerContext = (playerContext: PlayerMountContext, app: Pick<ComposerApp, 'stopPlayback'>): void => {
  const el = playerContext.el;
  if (!el) return;

  const parent = el.parentElement ?? null;
  playerContext.el = null;
  playerContext.loadedStreamUrl = null;
  const maybeStop: unknown = Reflect.get(el, 'stop');
  if (typeof maybeStop === 'function') Reflect.apply(maybeStop, el, []);

  teardownAmbientVideo(el.shadowRoot, 'video, audio');
  el.remove?.();
  if (parent) { parent.innerHTML = ''; parent.removeAttribute?.('data-mounted-view'); }
  void app.stopPlayback?.();
};

/** Renders and keeps the persistent `<sbc-video-player>` instance synchronized with playback state. */
export const renderPlayerView = (app: ComposerApp, state: ComposerState, viewHost: HTMLElement, playerContext: PlayerMountContext): boolean => {
  const pbInfo = app.getLastPlaybackInfo?.(), pbState = selectPlaybackState(app.playback);
  const errorInfo = state.activeError ? toErrorScreenInfo(state.activeError, '') : null;
  let mountedNew = false;

  const reset = (tag: string): void => { teardownHostVideos(viewHost); viewHost.innerHTML = ''; viewHost.setAttribute?.('data-mounted-view', tag); };

  if (errorInfo) {
    if (playerContext.el) teardownPlayerContext(playerContext, app);
    reset('player-error');
    mountEl(viewHost, 'sbc-error-screen', { errorInfo });
    return true;
  }

  if (!playerContext.el || !viewHost.contains(playerContext.el)) {
    reset(APP_VIEW_ID.PLAYER);
    mountedNew = true;

    const hdr = renderPanelHeader(
      viewHost,
      pbState.item?.title || 'Adaptive Video Player',
      pbState.item ? `${pbState.item.kind || 'MEDIA'} · ${(pbInfo?.format || 'ABR').toUpperCase()} — ${pbState.item.synopsis || 'Adaptive streaming.'}` : 'Adaptive HLS/DASH with WebVTT captions.',
    );
    if (typeof document !== 'undefined' && hdr) mountEl(hdr, 'button', { id: 'bmsse-episodes-drawer-btn', type: 'button', className: 'bmsse-filter-pill', hidden: true, textContent: 'Episodes' });

    playerContext.el = mountEl(viewHost, 'sbc-video-player');
    mountEl(viewHost, 'sbc-episode-drawer', { id: 'bmsse-episode-drawer' });
    playerContext.loadedStreamUrl = null;
  }

  const renegotiatedUrl: unknown = Reflect.get(playerContext.el, '__loadedStreamUrl');
  if (typeof renegotiatedUrl === 'string' && renegotiatedUrl === pbInfo?.streamUrl) {
    playerContext.loadedStreamUrl = renegotiatedUrl;
  }

  const prev: Partial<PlayerViewState> = playerContext.el.playerState ?? {};
  const pAudio = prev.audioTracks ?? [], pSubs = prev.subtitleTracks ?? [];
  const hasSource = hasPlayableSource(pbState, pbInfo);
  const loaded = Boolean(playerContext.loadedStreamUrl && (!pbInfo?.streamUrl || playerContext.loadedStreamUrl === pbInfo.streamUrl));
  const audioLabels = (pbInfo?.audioTracks ?? pbInfo?.audioTrackDescriptors ?? pbState.audioTracks ?? []).map(toTrackLabel).filter(Boolean);
  const subLabels = (pbInfo?.subtitleTracks ?? pbInfo?.subtitleTrackDescriptors ?? pbState.subtitleTracks ?? []).map(toTrackLabel).filter(Boolean);

  const merged = mergePlayerViewState(
    {
      ...pbState,
      ...(audioLabels.length > 0 ? { audioTracks: audioLabels } : {}),
      ...(subLabels.length > 0 ? { subtitleTracks: subLabels } : {}),
      status: !hasSource && pbState.status === PLAYBACK_STATUS.PLAYING ? PLAYBACK_STATUS.IDLE : pbState.status,
      subtitleTrack: loaded && pSubs.length && !pSubs.includes(pbState.subtitleTrack) ? (prev.subtitleTrack || 'off') : pbState.subtitleTrack,
    },
    {
      positionSec: prev.positionSec ?? 0, durationSec: prev.durationSec ?? 0, audioTracks: pAudio, subtitleTracks: pSubs,
      ...(prev.status !== undefined ? { status: prev.status } : {}),
      ...(prev.loadingState !== undefined ? { loadingState: prev.loadingState } : {}),
      ...(typeof prev.autoplayBlocked === 'boolean' ? { autoplayBlocked: prev.autoplayBlocked } : {}),
    },
    loaded,
  );

  const autoplayNext = typeof state.settings?.['autoplayNext'] === 'boolean' ? state.settings['autoplayNext'] : typeof prev.autoplayNext === 'boolean' ? prev.autoplayNext : undefined;
  const isLoading = Boolean(hasSource && pbInfo?.streamUrl && playerContext.loadedStreamUrl !== pbInfo.streamUrl);
  const { loadingState: mLoad, autoplayBlocked: mBlock, ...restMerged } = merged;
  const resLoad = isLoading ? 'loading' : mLoad;

  playerContext.el.playerState = {
    ...restMerged,
    ...(resLoad !== undefined ? { loadingState: resLoad } : {}),
    ...(typeof mBlock === 'boolean' ? { autoplayBlocked: mBlock } : {}),
    ...(autoplayNext !== undefined ? { autoplayNext } : {}),
  };

  const drawer = viewHost.querySelector?.('sbc-episode-drawer') ?? null;
  const epBtn = viewHost.querySelector?.<HTMLButtonElement>('#bmsse-episodes-drawer-btn') ?? null;
  if (drawer && pbState.item) {
    syncPlayerEpisodeDrawer({
      mounted: null, upNext: null, displayItem: pbState.item, drawer, episodesButton: epBtn, readRawSeasons, readRawEpisodes,
    });
  }

  if (isLoading && pbInfo?.streamUrl) {
    playerContext.loadedStreamUrl = pbInfo.streamUrl;
    const opts: ComposerLoadMediaOptions = {
      streamUrl: pbInfo.streamUrl, format: pbInfo.format || 'dash', drm: pbInfo.drm || null,
      deviceContext: app.deviceContext, eventBus: app.eventBus,
      posterUrl: pbState.item?.backdropUrl || pbState.item?.posterUrl || null,
      subtitlesText: pbInfo.sampleSubtitlesVtt || null, subtitlesUrl: pbInfo.subtitlesUrl ?? null,
      subtitleFallbackUrls: pbInfo.subtitleFallbackUrls ?? [],
      subtitleRequiresServerBurnIn: Boolean(pbInfo.subtitleRequiresServerBurnIn),
      audioTracks: (pbInfo.audioTracks ?? pbInfo.audioTrackDescriptors ?? []).map(toTrackLabel).filter(Boolean),
      subtitleTracks: (pbInfo.subtitleTracks ?? pbInfo.subtitleTrackDescriptors ?? []).map(toTrackLabel).filter(Boolean),
      assSubtitleUrl: pbInfo.assSubtitleUrl || null, fontAttachmentUrls: pbInfo.fontAttachmentUrls || [],
      skipSegments: pbInfo.skipSegments || [], autoSkipIntros: Boolean(state.settings?.['autoSkipIntros']), autoplay: true,
    };
    void playerContext.el.loadMedia(opts);
  }
  return mountedNew;
};

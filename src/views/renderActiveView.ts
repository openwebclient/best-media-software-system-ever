import {
  teardownAmbientVideo,
  type ErrorScreenInfo,
  type RouteState,
  type SbcErrorScreen,
  type SbcVideoPlayer,
} from 'shared-browser-client-components';
import type { ComposerApp, ComposerState } from '../types.ts';
import { VIEW_RENDERERS } from './renderers/index.ts';
import { mountEl, renderPanelHeader } from './renderers/rendererPrimitives.ts';

/** Mutable handle preserving the mounted `<sbc-video-player>` instance and active stream URL across re-renders. */
export interface PlayerMountContext {
  el: SbcVideoPlayer | null;
  loadedStreamUrl: string | null;
}

/** Route, reactive state, host container, and persistent player context passed to `renderActiveView`. */
export interface RenderActiveViewArgs {
  app: ComposerApp;
  view: string;
  route: RouteState;
  state: ComposerState;
  viewHost: HTMLElement;
  playerContext: PlayerMountContext;
}

/** Pauses and releases any mounted `<video>` / `<audio>` preview elements inside a view host container. */
export function teardownHostVideos(viewHost: HTMLElement | null | undefined): void {
  if (!viewHost) return;

  teardownAmbientVideo(viewHost, 'video, audio');
  viewHost.querySelectorAll?.('sbc-hero').forEach((hero) => {
    teardownAmbientVideo((hero as HTMLElement).shadowRoot, 'video, audio');
  });
}

/** Stops any playing HTMLMediaElement inside a player component and tears it down cleanly. */
export function teardownPlayerContext(
  playerContext: PlayerMountContext,
  app: Pick<ComposerApp, 'stopPlayback'>,
): void {
  const el = playerContext.el;
  if (!el) return;

  const stoppable = el as SbcVideoPlayer & { stop?: () => void };
  stoppable.stop?.();
  teardownAmbientVideo(el.shadowRoot, 'video, audio');

  el.remove?.();
  void app.stopPlayback?.();
  playerContext.el = null;
  playerContext.loadedStreamUrl = null;
}

/** Renders the active composer route view into viewHost while preserving mounted player instances across store ticks. */
export function renderActiveView({
  app,
  view,
  route,
  state,
  viewHost,
  playerContext,
}: RenderActiveViewArgs): void {
  if (view === 'player') {
    const pbInfo = app.getLastPlaybackInfo?.();
    const pbState = app.playback.getState();

    if (!playerContext.el || !viewHost.contains(playerContext.el)) {
      teardownHostVideos(viewHost);
      viewHost.innerHTML = '';

      const heading = pbState.item?.title || 'Adaptive Video Player';
      const sub = pbState.item
        ? `${pbState.item.kind || 'MEDIA'} · ${(pbInfo?.format || 'ABR').toUpperCase()} — ${pbState.item.synopsis || 'Adaptive streaming with WebVTT captions.'}`
        : 'Adaptive HLS/DASH playback with WebVTT captions and automatic teardown on exit.';
      renderPanelHeader(viewHost, heading, sub);

      playerContext.el = mountEl<SbcVideoPlayer>(viewHost, 'sbc-video-player');
      playerContext.loadedStreamUrl = null;
    }

    const prev = playerContext.el.playerState;
    const sameStream = Boolean(playerContext.loadedStreamUrl && (!pbInfo?.streamUrl || playerContext.loadedStreamUrl === pbInfo.streamUrl));

    playerContext.el.playerState = {
      ...pbState,
      durationSec: sameStream && prev?.durationSec && prev.durationSec > 0 && !pbState.isLive ? prev.durationSec : pbState.durationSec,
      audioTracks: sameStream && prev?.audioTracks?.length ? prev.audioTracks : pbState.audioTracks,
      subtitleTracks: sameStream && prev?.subtitleTracks && prev.subtitleTracks.length > 1 ? prev.subtitleTracks : pbState.subtitleTracks,
      ...(typeof state.settings?.['autoplayNext'] === 'boolean'
        ? { autoplayNext: Boolean(state.settings['autoplayNext']) }
        : typeof prev?.autoplayNext === 'boolean'
          ? { autoplayNext: prev.autoplayNext }
          : {}),
    };

    if (pbInfo?.streamUrl && playerContext.loadedStreamUrl !== pbInfo.streamUrl) {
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

    return;
  }

  if (playerContext.el) {
    teardownPlayerContext(playerContext, app);
  }

  if (viewHost.getAttribute?.('data-mounted-view') === view && (view === 'search' || view === 'books' || view === 'live-tv')) {
    if (view === 'search') {
      const searchEl = viewHost.querySelector('sbc-search-view') as (HTMLElement & { results?: unknown[] }) | null;
      if (searchEl) searchEl.results = Array.isArray(state.catalog?.searchResults) ? state.catalog.searchResults : [];
    }
    return;
  }

  teardownHostVideos(viewHost);
  viewHost.innerHTML = '';
  viewHost.setAttribute?.('data-mounted-view', view);

  const renderer = VIEW_RENDERERS[view as keyof typeof VIEW_RENDERERS];
  if (renderer) {
    renderer({ app, view, route, state, viewHost });
    return;
  }

  mountEl<SbcErrorScreen>(viewHost, 'sbc-error-screen', (errEl) => {
    errEl.errorInfo = (state.activeError as ErrorScreenInfo | null) || {
      code: 'ERR_NOT_FOUND',
      category: 'unknown',
      message: `Route not found: ${route.path}`,
      retryable: false,
    };
  });
}

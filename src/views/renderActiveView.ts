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

  const parent = el.parentElement ?? null;
  playerContext.el = null;
  playerContext.loadedStreamUrl = null;

  const stoppable = el as SbcVideoPlayer & { stop?: () => void };
  stoppable.stop?.();
  teardownAmbientVideo(el.shadowRoot, 'video, audio');
  el.remove?.();

  if (parent) {
    parent.innerHTML = '';
    parent.removeAttribute?.('data-mounted-view');
  }

  void app.stopPlayback?.();
}

/** Renders the active composer route view into viewHost; returns true when new view DOM was mounted. */
export function renderActiveView({
  app,
  view,
  route,
  state,
  viewHost,
  playerContext,
}: RenderActiveViewArgs): boolean {
  if (view === 'player') {
    const pbInfo = app.getLastPlaybackInfo?.();
    const pbState = app.playback.getState();
    let mountedNew = false;

    if (!playerContext.el || !viewHost.contains(playerContext.el)) {
      teardownHostVideos(viewHost);
      viewHost.innerHTML = '';
      viewHost.setAttribute?.('data-mounted-view', 'player');
      mountedNew = true;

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
    const resolvedSubTracks =
      sameStream && Array.isArray(prev?.subtitleTracks) && prev.subtitleTracks.length >= 1
        ? prev.subtitleTracks
        : pbState.subtitleTracks;
    const resolvedSubTrack =
      sameStream && Array.isArray(prev?.subtitleTracks) && !resolvedSubTracks.includes(pbState.subtitleTrack)
        ? (prev.subtitleTrack || 'off')
        : pbState.subtitleTrack;

    playerContext.el.playerState = {
      ...pbState,
      durationSec: sameStream && prev?.durationSec && prev.durationSec > 0 && !pbState.isLive ? prev.durationSec : pbState.durationSec,
      audioTracks: sameStream && prev?.audioTracks?.length ? prev.audioTracks : pbState.audioTracks,
      subtitleTracks: resolvedSubTracks,
      subtitleTrack: resolvedSubTrack,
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

    return mountedNew;
  }

  if (playerContext.el) {
    teardownPlayerContext(playerContext, app);
  }

  const reusableTag =
    view === 'search' ? 'sbc-search-view' : view === 'books' ? 'sbc-book-reader' : view === 'live-tv' ? 'sbc-live-tv-guide' : null;
  if (reusableTag && viewHost.getAttribute?.('data-mounted-view') === view && viewHost.querySelector?.(reusableTag)) {
    if (view === 'search') {
      const searchEl = viewHost.querySelector('sbc-search-view') as (HTMLElement & { results?: unknown[] }) | null;
      if (searchEl) searchEl.results = Array.isArray(state.catalog?.searchResults) ? state.catalog.searchResults : [];
    }
    return false;
  }

  teardownHostVideos(viewHost);
  viewHost.innerHTML = '';
  viewHost.setAttribute?.('data-mounted-view', view);

  const renderer = VIEW_RENDERERS[view as keyof typeof VIEW_RENDERERS];
  if (renderer) {
    renderer({ app, view, route, state, viewHost });
    return true;
  }

  mountEl<SbcErrorScreen>(viewHost, 'sbc-error-screen', (errEl) => {
    errEl.errorInfo = (state.activeError as ErrorScreenInfo | null) || {
      code: 'ERR_NOT_FOUND',
      category: 'unknown',
      message: `Route not found: ${route.path}`,
      retryable: false,
    };
  });
  return true;
}

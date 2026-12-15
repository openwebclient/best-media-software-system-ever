import type {
  ErrorScreenInfo,
  RouteState,
  SbcErrorScreen,
  SbcVideoPlayer,
} from 'shared-browser-client-components';
import type { ComposerApp, ComposerState } from '../types.ts';
import { VIEW_RENDERERS } from './renderers/index.ts';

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

export function renderActiveView({
  app,
  view,
  route,
  state,
  viewHost,
  playerContext,
}: RenderActiveViewArgs): void {
  if (view === 'player') {
    if (!playerContext.el || !viewHost.contains(playerContext.el)) {
      viewHost.innerHTML = '';
      playerContext.el = document.createElement('sbc-video-player') as SbcVideoPlayer;
      playerContext.loadedStreamUrl = null;
      viewHost.appendChild(playerContext.el);
    }

    playerContext.el.playerState = app.playback.getState();
    const pbInfo = app.getLastPlaybackInfo?.();
    if (pbInfo?.streamUrl && playerContext.loadedStreamUrl !== pbInfo.streamUrl) {
      playerContext.loadedStreamUrl = pbInfo.streamUrl;
      void playerContext.el.loadMedia({
        streamUrl: pbInfo.streamUrl,
        format: pbInfo.format || 'dash',
        drm: pbInfo.drm || null,
        deviceContext: app.deviceContext,
        eventBus: app.eventBus,
        subtitlesText: pbInfo.sampleSubtitlesVtt || null,
        autoplay: true,
      });
    }

    return;
  }

  if (playerContext.el) {
    void app.stopPlayback?.();
    playerContext.el = null;
    playerContext.loadedStreamUrl = null;
  }
  viewHost.innerHTML = '';

  const renderer = VIEW_RENDERERS[view as keyof typeof VIEW_RENDERERS];
  if (renderer) {
    renderer({ app, view, route, state, viewHost });
    return;
  }

  const errEl = document.createElement('sbc-error-screen') as SbcErrorScreen;
  errEl.errorInfo = (state.activeError as ErrorScreenInfo | null) || {
    code: 'ERR_NOT_FOUND',
    category: 'unknown',
    message: `Route not found: ${route.path}`,
    retryable: false,
  };
  viewHost.appendChild(errEl);
}

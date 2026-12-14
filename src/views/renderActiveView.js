import { VIEW_RENDERERS } from './renderers/index.js';

export function renderActiveView({
  app,
  view,
  route,
  state,
  viewHost,
  playerContext,
}) {
  if (view === 'player') {
    if (!playerContext.el || !viewHost.contains(playerContext.el)) {
      viewHost.innerHTML = '';
      playerContext.el = document.createElement('sbc-video-player');
      playerContext.loadedStreamUrl = null;
      viewHost.appendChild(playerContext.el);
    }
    playerContext.el.playerState = app.playback.getState();
    const pbInfo = app.getLastPlaybackInfo?.();
    if (pbInfo?.streamUrl && playerContext.loadedStreamUrl !== pbInfo.streamUrl) {
      playerContext.loadedStreamUrl = pbInfo.streamUrl;
      playerContext.el.loadMedia({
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
    app.stopPlayback?.();
    playerContext.el = null;
    playerContext.loadedStreamUrl = null;
  }
  viewHost.innerHTML = '';

  const renderer = VIEW_RENDERERS[view];
  if (renderer) {
    renderer({ app, view, route, state, viewHost });
    return;
  }

  const errEl = document.createElement('sbc-error-screen');
  errEl.errorInfo = state.activeError || {
    code: 'ERR_NOT_FOUND',
    category: 'unknown',
    message: `Route not found: ${route.path}`,
    retryable: false,
  };
  viewHost.appendChild(errEl);
}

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

function stopMediaNodes(root: ParentNode | null | undefined): void {
  root?.querySelectorAll?.('video, audio').forEach((node) => {
    const media = node as HTMLMediaElement;
    try {
      media.pause?.();
      media.removeAttribute?.('src');
      if ('src' in media) media.src = '';
      media.load?.();
    } catch {
      // Ignore teardown errors on synthetic DOM video mocks
    }
  });
}

/** Pauses and releases any mounted `<video>` / `<audio>` preview elements inside a view host container. */
export function teardownHostVideos(viewHost: HTMLElement | null | undefined): void {
  if (!viewHost) return;

  stopMediaNodes(viewHost);
  viewHost.querySelectorAll?.('sbc-hero').forEach((hero) => {
    stopMediaNodes((hero as HTMLElement).shadowRoot);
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
  stopMediaNodes(el.shadowRoot);

  el.remove?.();
  void app.stopPlayback?.();
  playerContext.el = null;
  playerContext.loadedStreamUrl = null;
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
      teardownHostVideos(viewHost);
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

  const mountedView = viewHost.getAttribute?.('data-mounted-view') ?? null;
  if (mountedView === view && (view === 'search' || view === 'books' || view === 'live-tv')) {
    if (view === 'search') {
      const searchEl = viewHost.querySelector('sbc-search-view') as (HTMLElement & { query?: string; results?: unknown[] }) | null;
      if (searchEl) {
        const cat = state.catalog;
        searchEl.results = Array.isArray(cat?.searchResults) ? cat.searchResults : [];
        return;
      }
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

  const errEl = document.createElement('sbc-error-screen') as SbcErrorScreen;
  errEl.errorInfo = (state.activeError as ErrorScreenInfo | null) || {
    code: 'ERR_NOT_FOUND',
    category: 'unknown',
    message: `Route not found: ${route.path}`,
    retryable: false,
  };
  viewHost.appendChild(errEl);
}

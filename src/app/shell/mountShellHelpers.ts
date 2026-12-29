import { createOpsSignalsClient } from '@openwebclient/core';
import type {
  SbcDevToolsOverlay,
  SbcGuidedTour,
  SbcLayoutInspector,
  SbcPersonaLens,
} from '@openwebclient/ui-chrome';
import type { SbcNotificationCenter, SbcSideNav } from '@openwebclient/ui-kit';
import type { SbcAudioMiniPlayer } from '@openwebclient/ui-player-chrome';
import { SBC_TAGS } from '@openwebclient/ui-tokens/tags';
import { selectAudioQueueState } from '#selectors';
import type { ComposerApp } from '#types';
import { ensureAudioMiniPlayerRegistered } from '../lazyComponentGroups.ts';

/** Queried DOM shell element references hydrated inside `mountMediaViews`. */
export interface ComposerShellRefs {
  readonly docEl: HTMLElement | null;
  readonly shellEl: HTMLElement;
  readonly navEl: SbcSideNav | null;
  readonly mainEl: HTMLElement | null;
  readonly notifsEl: SbcNotificationCenter | null;
  readonly viewHost: HTMLElement;
  readonly audioBar: SbcAudioMiniPlayer | null;
  readonly diagEl: Element | null;
  readonly layoutInspectorEl: SbcLayoutInspector | null;
  readonly tourSlot: HTMLElement | null;
  readonly tourEl: SbcGuidedTour | null;
  readonly personaEl: SbcPersonaLens | null;
  readonly overlayEl: SbcDevToolsOverlay | null;
}

/** Queries all strongly-typed custom elements and shell slots within `rootContainer`. */
export const queryComposerShellRefs = (rootContainer: HTMLElement): ComposerShellRefs => {
  const q = <T extends Element>(sel: string): T | null => rootContainer.querySelector<T>(sel);
  return {
    docEl: rootContainer.ownerDocument?.documentElement ?? null,
    shellEl: q<HTMLElement>('.bmsse-shell') ?? rootContainer,
    navEl: q<SbcSideNav>('#bmsse-nav'), mainEl: q<HTMLElement>('#bmsse-main'),
    notifsEl: q<SbcNotificationCenter>('#bmsse-notifs'),
    viewHost: q<HTMLElement>('#openclient-view-host') ?? q<HTMLElement>('#bmsse-view') ?? rootContainer,
    audioBar: q<SbcAudioMiniPlayer>('#bmsse-audio-bar'), diagEl: q('#diagnostics'),
    layoutInspectorEl: q<SbcLayoutInspector>('#bmsse-layout-inspector'), tourSlot: q<HTMLElement>('#bmsse-tour-slot'),
    tourEl: q<SbcGuidedTour>('#bmsse-guided-tour'), personaEl: q<SbcPersonaLens>('#bmsse-persona-lens'),
    overlayEl: q<SbcDevToolsOverlay>('#bmsse-devtools'),
  };
};

/** Creates the composer Ops Signals client bound to HTTPS `<meta name="ops-signals-url">` when enabled. */
export const createComposerOpsSignals = (appId: string, app: Pick<ComposerApp, 'deviceContext'>, rootContainer: HTMLElement) => {
  const sig = rootContainer.ownerDocument?.querySelector?.('meta[name="ops-signals-url"]')?.getAttribute('content')?.trim();
  const isHttps = typeof window < 'u' && window.location?.protocol === 'https:';
  return createOpsSignalsClient({
    app: appId, targetId: app.deviceContext.targetId, endpointUrl: isHttps && sig ? sig : null,
    batchSize: 5, flushIntervalMs: 8000, attachBrowserListeners: isHttps,
  });
};

/** Synchronizes `<sbc-audio-mini-player>` state and lazy-loads its component group once a track is active. */
export const syncAudioMiniPlayerBar = (audioBar: SbcAudioMiniPlayer | null, audioQueue: ComposerApp['audioQueue']): void => {
  if (!audioBar) return;
  const audioState = selectAudioQueueState(audioQueue);
  if (audioState.currentTrack && typeof customElements < 'u' && !customElements.get(SBC_TAGS.AUDIO_MINI_PLAYER)) {
    void ensureAudioMiniPlayerRegistered().then(() => { audioBar.queueState = selectAudioQueueState(audioQueue); });
  }
  audioBar.queueState = audioState;
};

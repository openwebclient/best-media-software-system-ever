import { createOpsSignalsClient } from '@openwebclient/core';
import { STORAGE_KEYS } from '@openwebclient/primitives/storage-keys';
import {
  registerGlossaryDictionary,
  type GlossaryDictionary,
  type SbcDevToolsOverlay,
  type SbcGuidedTour,
  type SbcLayoutInspector,
  type SbcPersonaLens,
} from '@openwebclient/ui-chrome';
import { APP_SHELL_STYLES } from '@openwebclient/ui-chrome/shell';
import type { SbcNotificationCenter, SbcSideNav } from '@openwebclient/ui-kit';
import type { SbcAudioMiniPlayer } from '@openwebclient/ui-player-chrome';
import { SBC_CINEMA_SHELL_CSS } from '@openwebclient/ui-tokens/shell';
import { SBC_TAGS } from '@openwebclient/ui-tokens/tags';
import { selectAudioQueueState } from '#selectors';
import type { ComposerApp } from '#types';
import { safeJsonParse } from '#utils';
import { ensureAudioMiniPlayerRegistered } from '../lazyComponentGroups.ts';
import { toMediaSurfaceData, type MediaSurfaceData } from './surfaceDataParser.ts';

export type { MediaSurfaceData };

const SHELL_STYLE_ID = 'bmsse-shell-styles';

/** Interactive callbacks triggered by the Guided Tour walkthrough steps. */
export interface MediaSurfaceChromeCallbacks {
  readonly openInspector: () => void;
  readonly expandPersona: () => void;
}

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

/** Injects shared `@openwebclient/ui-tokens/shell` and `@openwebclient/ui-chrome/shell` styles once per document. */
export const ensureMediaShellStyles = (doc: Document | null | undefined): void => {
  if (!doc?.head || doc.getElementById?.(SHELL_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = SHELL_STYLE_ID;
  style.textContent = `${SBC_CINEMA_SHELL_CSS}\n${APP_SHELL_STYLES}\n${APP_SHELL_STYLES.replaceAll('.sbc-', '.bmsse-')}`;
  doc.head.appendChild(style);
};

/** Hydrates `<sbc-persona-lens>`, `<sbc-guided-tour>`, and `<sbc-glossary-panel>`, returning the glossary dictionary. */
export const mountMediaSurfaceChrome = (
  root: HTMLElement,
  app: ComposerApp,
  callbacks: MediaSurfaceChromeCallbacks,
): GlossaryDictionary | null => {
  const raw = root.ownerDocument?.getElementById?.('bmsse-surface-data')?.textContent?.trim();
  const data = raw ? toMediaSurfaceData(safeJsonParse(raw)) : null;
  if (!data) return null;

  const q = <T extends keyof HTMLElementTagNameMap>(tag: T) => root.querySelector<HTMLElementTagNameMap[T]>(tag);
  const persona = q(SBC_TAGS.PERSONA_LENS), tour = q(SBC_TAGS.GUIDED_TOUR);
  if (persona && data.personaEntries?.length) persona.entries = data.personaEntries;

  if (tour && data.tourSteps?.length) {
    tour.storageKey = STORAGE_KEYS.GUIDED_TOUR_DISMISSED;
    tour.steps = data.tourSteps;
    tour.onStepAction = (id: string) => {
      if (id === 'inspector') callbacks.openInspector();
      else if (id === 'role') callbacks.expandPersona();
      else app.router.navigate(id === 'search' ? '/search' : '/browse');
      tour.completeStep(id);
    };
  }

  const dict = data.glossary && Object.keys(data.glossary).length > 0 ? data.glossary : null;
  if (dict) {
    registerGlossaryDictionary(dict);
    const glossary = q(SBC_TAGS.GLOSSARY_PANEL);
    if (glossary) glossary.dictionary = dict;
  }
  return dict;
};

/** Queries all strongly-typed custom elements and shell slots within `rootContainer`. */
export const queryComposerShellRefs = (rootContainer: HTMLElement): ComposerShellRefs => {
  const q = <T extends Element>(sel: string): T | null => rootContainer.querySelector<T>(sel);
  const b = <T extends Element>(id: string): T | null => q<T>(`#bmsse-${id}`);
  return {
    docEl: rootContainer.ownerDocument?.documentElement ?? null,
    shellEl: q<HTMLElement>('.bmsse-shell') ?? rootContainer,
    navEl: b<SbcSideNav>('nav'), mainEl: b<HTMLElement>('main'),
    notifsEl: b<SbcNotificationCenter>('notifs'),
    viewHost: q<HTMLElement>('#openclient-view-host') ?? b<HTMLElement>('view') ?? rootContainer,
    audioBar: b<SbcAudioMiniPlayer>('audio-bar'), diagEl: q('#diagnostics'),
    layoutInspectorEl: b<SbcLayoutInspector>('layout-inspector'), tourSlot: b<HTMLElement>('tour-slot'),
    tourEl: b<SbcGuidedTour>('guided-tour'), personaEl: b<SbcPersonaLens>('persona-lens'),
    overlayEl: b<SbcDevToolsOverlay>('devtools'),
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

import * as sbc from 'shared-browser-client-components';
import type { GlossaryDictionary } from 'shared-browser-client-components';
import type { ComposerApp } from '#types';
import { safeJsonParse } from '#utils';
import { toMediaSurfaceData, type MediaSurfaceData } from './surfaceDataParser.ts';

export type { MediaSurfaceData };

/** Interactive callbacks triggered by the Guided Tour walkthrough steps. */
export interface MediaSurfaceChromeCallbacks {
  readonly openInspector: () => void;
  readonly expandPersona: () => void;
}

/**
 * Renders the multi-line semantic HTML shell for OpenClient Media with consolidated
 * `<sbc-side-nav>` chrome, dedicated Stakeholder Deep Dive / Guided Tour / Glossary slots,
 * and a progressive-disclosure `<sbc-layout-inspector>` + `<sbc-devtools-overlay>` dock.
 */
export function renderMediaShellHtml(safeAreaInsetPx: number): string {
  return `<a class="bmsse-skip-link" href="#bmsse-main">Skip to main content</a><div class="bmsse-shell" data-safe-area-inset="${safeAreaInsetPx}"><sbc-side-nav id="bmsse-nav" layout="top-bar"></sbc-side-nav><main id="bmsse-main" class="bmsse-main" data-active-view="home"><div class="bmsse-persona-slot"><sbc-persona-lens id="bmsse-persona-lens" aria-label="Role-Perspective Deep Dive"></sbc-persona-lens></div><sbc-notification-center id="bmsse-notifs"></sbc-notification-center><div id="bmsse-tour-slot" class="bmsse-tour-slot"><sbc-guided-tour id="bmsse-guided-tour" aria-label="Interactive Guided Walkthrough"></sbc-guided-tour></div><section id="bmsse-view"></section><footer class="bmsse-surface-bottom"><sbc-glossary-panel id="bmsse-glossary" heading="Streaming &amp; Smart TV Glossary"></sbc-glossary-panel></footer><sbc-audio-mini-player id="bmsse-audio-bar"></sbc-audio-mini-player><pre id="diagnostics" class="bmsse-sr-only"></pre></main></div><div class="bmsse-devtools-dock"><sbc-layout-inspector id="bmsse-layout-inspector" hide-trigger></sbc-layout-inspector><sbc-devtools-overlay id="bmsse-devtools" compact hide-trigger></sbc-devtools-overlay></div>`;
}

/** Hydrates `<sbc-persona-lens>`, `<sbc-guided-tour>`, and `<sbc-glossary-panel>`, returning the glossary dictionary. */
export function mountMediaSurfaceChrome(
  root: HTMLElement,
  app: ComposerApp,
  callbacks: MediaSurfaceChromeCallbacks,
): GlossaryDictionary | null {
  const raw = root.ownerDocument?.getElementById?.('bmsse-surface-data')?.textContent?.trim();
  if (!raw) return null;

  const data = toMediaSurfaceData(safeJsonParse(raw));
  if (!data) return null;

  const q = <T extends keyof HTMLElementTagNameMap>(tag: T) => root.querySelector<HTMLElementTagNameMap[T]>(tag);
  const persona = q('sbc-persona-lens');
  if (persona && data.personaEntries?.length) persona.entries = data.personaEntries;

  const tour = q('sbc-guided-tour');
  if (tour && data.tourSteps?.length) {
    tour.storageKey = 'bmsse-guided-tour-v1';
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
    sbc.registerGlossaryDictionary(dict);
    const glossary = q('sbc-glossary-panel');
    if (glossary) glossary.dictionary = dict;
  }
  return dict;
}

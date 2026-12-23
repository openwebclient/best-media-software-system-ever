import * as sbc from 'shared-browser-client-components';
import type {
  GlossaryDictionary,
  GuidedTourStep,
  PersonaLensEntry,
  SbcGlossaryPanel,
  SbcGuidedTour,
  SbcPersonaLens,
} from 'shared-browser-client-components';
import type { ComposerApp } from '../types.ts';

/** Static RFC-005 §4 surface payloads hydrated from `#bmsse-surface-data` in `index.html`. */
export interface MediaSurfaceData {
  readonly personaEntries?: readonly PersonaLensEntry[];
  readonly tourSteps?: readonly GuidedTourStep[];
  readonly glossary?: GlossaryDictionary;
}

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
  return `
<a class="bmsse-skip-link" href="#bmsse-main">Skip to main content</a>
<div class="bmsse-shell" style="padding:${safeAreaInsetPx}px">
  <sbc-side-nav id="bmsse-nav" layout="top-bar"></sbc-side-nav>
  <main id="bmsse-main" class="bmsse-main" data-active-view="home">
    <div class="bmsse-persona-slot">
      <sbc-persona-lens id="bmsse-persona-lens" aria-label="Role-Perspective Deep Dive"></sbc-persona-lens>
    </div>
    <sbc-notification-center id="bmsse-notifs"></sbc-notification-center>
    <div id="bmsse-tour-slot" class="bmsse-tour-slot">
      <sbc-guided-tour id="bmsse-guided-tour" aria-label="Interactive Guided Walkthrough"></sbc-guided-tour>
    </div>
    <section id="bmsse-view"></section>
    <footer class="bmsse-surface-bottom">
      <sbc-glossary-panel id="bmsse-glossary" heading="Streaming &amp; Smart TV Glossary"></sbc-glossary-panel>
    </footer>
    <sbc-audio-mini-player id="bmsse-audio-bar"></sbc-audio-mini-player>
    <pre id="diagnostics" class="bmsse-sr-only"></pre>
  </main>
</div>
<div class="bmsse-devtools-dock">
  <sbc-layout-inspector id="bmsse-layout-inspector" hide-trigger></sbc-layout-inspector>
  <sbc-devtools-overlay id="bmsse-devtools" compact hide-trigger></sbc-devtools-overlay>
</div>`.trim();
}

/** Hydrates `<sbc-persona-lens>`, `<sbc-guided-tour>`, and `<sbc-glossary-panel>`, returning the glossary dictionary. */
export function mountMediaSurfaceChrome(
  root: HTMLElement,
  app: ComposerApp,
  callbacks: MediaSurfaceChromeCallbacks,
): GlossaryDictionary | null {
  const raw = root.ownerDocument?.getElementById?.('bmsse-surface-data')?.textContent?.trim();
  if (!raw) return null;

  let data: MediaSurfaceData;
  try {
    data = JSON.parse(raw) as MediaSurfaceData;
  } catch {
    return null;
  }

  const persona = root.querySelector('#bmsse-persona-lens') as SbcPersonaLens | null;
  if (persona && data.personaEntries?.length) persona.entries = data.personaEntries;

  const tour = root.querySelector('#bmsse-guided-tour') as SbcGuidedTour | null;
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
    const glossary = root.querySelector('#bmsse-glossary') as SbcGlossaryPanel | null;
    if (glossary) glossary.dictionary = dict;
  }
  return dict;
}

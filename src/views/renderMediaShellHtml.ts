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

/**
 * Renders the multi-line semantic HTML shell for OpenClient Media with dedicated
 * static flow slots for the 6-role Stakeholder Deep Dive, Guided Tour, view host,
 * and bottom collapsible Glossary.
 */
export function renderMediaShellHtml(safeAreaInsetPx: number): string {
  return `
<a class="bmsse-skip-link" href="#bmsse-main">Skip to main content</a>
<div class="bmsse-shell" style="padding:${safeAreaInsetPx}px">
  <sbc-side-nav id="bmsse-nav">
    <div slot="actions" class="bmsse-nav-actions">
      <form id="bmsse-quick-search" class="bmsse-search-form" role="search">
        <input id="bmsse-quick-search-input" class="bmsse-search-input" type="search" placeholder="Search titles, live..." aria-label="Search catalog" />
      </form>
      <span class="bmsse-sr-only"><sbc-app-version></sbc-app-version></span>
      <sbc-devtools-overlay id="bmsse-devtools" compact></sbc-devtools-overlay>
    </div>
  </sbc-side-nav>
  <button id="theme-toggle" type="button" aria-label="Toggle light and dark theme" aria-pressed="false"></button>
  <main id="bmsse-main" class="bmsse-main" data-active-view="home">
    <sbc-notification-center id="bmsse-notifs"></sbc-notification-center>
    <div class="bmsse-surface-top">
      <sbc-persona-lens id="bmsse-persona-lens"></sbc-persona-lens>
      <sbc-guided-tour id="bmsse-guided-tour"></sbc-guided-tour>
    </div>
    <section id="bmsse-view"></section>
    <div class="bmsse-surface-bottom">
      <sbc-glossary-panel id="bmsse-glossary" heading="Streaming &amp; Smart TV Glossary"></sbc-glossary-panel>
    </div>
    <sbc-audio-mini-player id="bmsse-audio-bar"></sbc-audio-mini-player>
    <pre id="diagnostics" class="bmsse-sr-only"></pre>
  </main>
</div>`.trim();
}

/** Hydrates `<sbc-persona-lens>`, `<sbc-guided-tour>`, and `<sbc-glossary-panel>`, returning the glossary dictionary. */
export function mountMediaSurfaceChrome(
  root: HTMLElement,
  app: ComposerApp,
  toggleDevTools: () => void,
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
      if (id === 'inspector') toggleDevTools();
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

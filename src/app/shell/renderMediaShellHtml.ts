import { registerGlossaryDictionary, type GlossaryDictionary } from '@openwebclient/ui-chrome';
import { APP_SHELL_STYLES, renderAppShellMarkup } from '@openwebclient/ui-chrome/shell';
import { SBC_CINEMA_SHELL_CSS } from '@openwebclient/ui-tokens/shell';
import type { ComposerApp } from '#types';
import { safeJsonParse } from '#utils';
import { toMediaSurfaceData, type MediaSurfaceData } from './surfaceDataParser.ts';

export type { MediaSurfaceData };

const SHELL_STYLE_ID = 'bmsse-shell-styles';

/** Interactive callbacks triggered by the Guided Tour walkthrough steps. */
export interface MediaSurfaceChromeCallbacks {
  readonly openInspector: () => void;
  readonly expandPersona: () => void;
}

/** Injects shared `@openwebclient/ui-tokens/shell` and `@openwebclient/ui-chrome/shell` styles once per document. */
export const ensureMediaShellStyles = (doc: Document | null | undefined): void => {
  if (!doc?.head || typeof doc.createElement !== 'function' || doc.getElementById?.(SHELL_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = SHELL_STYLE_ID;
  style.textContent = `${SBC_CINEMA_SHELL_CSS}\n${APP_SHELL_STYLES}\n${APP_SHELL_STYLES.replaceAll('.sbc-', '.bmsse-')}`;
  doc.head.appendChild(style);
};

/**
 * Renders the multi-line semantic HTML shell for OpenClient Media with consolidated
 * `<sbc-side-nav>` chrome, dedicated Stakeholder Deep Dive / Guided Tour / Glossary slots,
 * and a progressive-disclosure `<sbc-layout-inspector>` + `<sbc-devtools-overlay>` dock.
 */
export const renderMediaShellHtml = (safeAreaInsetPx: number): string =>
  renderAppShellMarkup({ safeAreaInsetPx, classPrefix: 'bmsse', glossaryHeading: 'Streaming &amp; Smart TV Glossary' });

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
  const persona = q('sbc-persona-lens'), tour = q('sbc-guided-tour');
  if (persona && data.personaEntries?.length) persona.entries = data.personaEntries;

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
    registerGlossaryDictionary(dict);
    const glossary = q('sbc-glossary-panel');
    if (glossary) glossary.dictionary = dict;
  }
  return dict;
};

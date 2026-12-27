import { OPEN_COMICS_AND_MANGA_LIBRARY } from 'shared-browser-client-components';
import { mountEl, renderPanelHeader, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Renders the `/comics` RTL Manga and LTR Comics reader view. */
export function renderComicsView({ viewHost }: ViewRendererContext): void {
  renderPanelHeader(viewHost, 'Comics &amp; Manga Reader', 'RTL Manga &amp; LTR Action Comics.');
  const picker = mountEl(viewHost, 'div', { className: 'bmsse-comic-picker' });
  const reader = mountEl(viewHost, 'sbc-book-reader');

  const pick = (id: string): void => {
    const vol = OPEN_COMICS_AND_MANGA_LIBRARY.find((v) => v.id === id) ?? OPEN_COMICS_AND_MANGA_LIBRARY[0];
    picker.innerHTML = OPEN_COMICS_AND_MANGA_LIBRARY.map(
      (v) => `<button type="button" class="bmsse-comic-pill${v.id === vol?.id ? ' active' : ''}" data-comic="${v.id}" data-focusable="true">${v.kind} · ${v.title.split('—')[0]?.trim()} (${v.pages.length}p)</button>`,
    ).join('');
    if (vol) reader.bookState = { title: vol.title, format: vol.format, readingDirection: vol.readingDirection, pages: vol.pages, currentPage: 0 };
  };

  picker.addEventListener('click', (e) => {
    const c = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('button[data-comic]')?.dataset['comic'] : undefined;
    if (c) pick(c);
  });
  pick(OPEN_COMICS_AND_MANGA_LIBRARY[0]?.id ?? '');
}

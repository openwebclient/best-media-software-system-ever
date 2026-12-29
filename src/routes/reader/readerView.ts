import { renderSharedReaderView } from '@openwebclient/app-kit/reader';
import { OPEN_COMICS_AND_MANGA_LIBRARY } from '@openwebclient/backend-mock';
import { SBC_TAGS } from '@openwebclient/ui-tokens/tags';
import { mountEl, renderPanelHeader, type ViewRendererContext } from '../../components/index.ts';

/** Renders the `/reader` and `/reader/:id` comic/manga reader view using `@openwebclient/app-kit/reader`. */
export const renderReaderView = ({ app, route, viewHost }: ViewRendererContext): void => {
  renderPanelHeader(viewHost, 'Reader', 'RTL Manga & LTR Comics Reader.');
  const bookReaderEl = mountEl(viewHost, SBC_TAGS.BOOK_READER);
  renderSharedReaderView({
    route: route.path,
    params: route.params,
    bookReaderEl,
    router: app.router,
    items: OPEN_COMICS_AND_MANGA_LIBRARY,
  });
};

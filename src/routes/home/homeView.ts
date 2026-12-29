import {
  canAutoplayHeroPreview,
  isRuntimeHeroPreviewAllowed,
  renderSharedHomeHero,
  renderSharedHomeRails,
  type HeroPreviewGateInput,
  type SharedCarouselElementLike,
} from '@openwebclient/app-kit/views';
import { selectCatalogState, selectIsItemInWatchlist } from '#selectors';
import { pickStrings, toRecordArray } from '#utils';
import { optStr, toCatalogCard } from '../../features/catalog/index.ts';
import { mountEl, resolveCatalogArtworkUrl, type ViewRendererContext } from '../../components/index.ts';

export { canAutoplayHeroPreview, type HeroPreviewGateInput };

/** Renders the `/` home hero and catalog rails view. */
export const renderHomeView = ({ app, state, viewHost }: ViewRendererContext): void => {
  const catalog = selectCatalogState(state);

  if (catalog.hero) {
    const h = catalog.hero, id = String(h['id'] ?? ''), art = resolveCatalogArtworkUrl(id, h['backdropUrl'] ?? h['posterUrl']);
    const allow = isRuntimeHeroPreviewAllowed({
      ...(app.deviceContext?.clientClass !== undefined ? { clientClass: app.deviceContext.clientClass } : {}),
      ...(app.deviceContext?.isAnOldDevice !== undefined ? { isAnOldDevice: app.deviceContext.isAnOldDevice } : {}),
      featureFlags: app.featureFlags,
    });
    const inList = selectIsItemInWatchlist(state, id);
    const previewUrl = allow ? optStr(h['previewUrl']) : undefined;

    mountEl(viewHost, 'sbc-hero', (hero) => {
      renderSharedHomeHero(hero, {
        item: {
          id, title: String(h['title'] ?? ''),
          ...pickStrings(h, ['kind', 'rating', 'synopsis', 'durationLabel']),
          year: typeof h['year'] === 'number' ? h['year'] : null,
          ...(art !== undefined ? { backdropUrl: art, posterUrl: art } : {}),
          ...(previewUrl !== undefined ? { previewUrl } : {}),
          inWatchlist: inList,
        },
        inWatchlist: inList,
        allowAutoplayPreview: allow,
        fullBleed: true,
      });
    });
  }

  const container = mountEl(viewHost, 'div', { className: 'bmsse-home-rails' });
  const rails = (catalog.rails ?? []).map((rail) => ({
    title: typeof rail['title'] === 'string' ? rail['title'] : '',
    items: toRecordArray(rail['items']).filter((e) => typeof e['id'] === 'string').map(toCatalogCard),
  }));

  const railEls: HTMLElement[] = [];
  renderSharedHomeRails(
    { appendChild: () => { const el = railEls.shift(); if (el) container.appendChild(el); } },
    rails,
    (): SharedCarouselElementLike => {
      const el = document.createElement('sbc-carousel');
      railEls.push(el);
      return {
        set titleText(v: string) { el.titleText = v; },
        set items(v: ReadonlyArray<Record<string, unknown>>) { Reflect.set(el, 'items', v); },
        setAttribute: (k: string, v: string) => el.setAttribute(k, v),
      };
    },
  );
};

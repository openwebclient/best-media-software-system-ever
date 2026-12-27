import { canPlayAmbientPreview, detectRuntimeAmbientPreviewGate } from 'shared-browser-client-components';
import { selectCatalogState, selectIsItemInWatchlist } from '#selectors';
import type { ComposerApp } from '#types';
import { pickStrings, toRecordArray } from '#utils';
import { optStr, toCatalogCard } from '../renderers/catalogHelpers.ts';
import { mountEl, resolveCatalogArtworkUrl, type ViewRendererContext } from '../renderers/rendererPrimitives.ts';

/** Capability and accessibility inputs governing gated muted hero video preview playback. */
export interface HeroPreviewGateInput {
  readonly clientClass?: string;
  readonly isAnOldDevice?: boolean;
  readonly prefersReducedMotion?: boolean;
  readonly lowMemoryMode?: boolean;
  readonly saveData?: boolean;
}

/** Returns true only when muted hero preview video is safe for device, memory, bandwidth, and motion preferences. */
export function canAutoplayHeroPreview(i: HeroPreviewGateInput): boolean {
  const lowMem = (i.lowMemoryMode || i.isAnOldDevice) ? true : undefined;
  return i.clientClass !== 'console' && canPlayAmbientPreview({
    ...(i.clientClass !== undefined ? { clientClass: i.clientClass } : {}),
    ...(i.prefersReducedMotion !== undefined ? { reducedMotion: i.prefersReducedMotion } : {}),
    ...(lowMem !== undefined ? { lowMemoryMode: lowMem } : {}),
    ...(i.saveData !== undefined ? { saveData: i.saveData } : {}),
  });
}

function isHeroPreviewAllowed(app: ComposerApp): boolean {
  const mem: unknown = typeof navigator !== 'undefined' ? Reflect.get(navigator, 'deviceMemory') : undefined;
  const lowMem = Boolean(app.deviceContext?.isAnOldDevice || app.featureFlags?.getAll?.()['lowMemoryMode'] || (typeof mem === 'number' && mem <= 2));
  const gate = detectRuntimeAmbientPreviewGate({
    ...(app.deviceContext?.clientClass !== undefined ? { clientClass: app.deviceContext.clientClass } : {}),
    ...(lowMem ? { lowMemoryMode: true } : {}),
  });
  return app.deviceContext?.clientClass !== 'console' && canPlayAmbientPreview(gate);
}

/** Renders the `/` home hero and catalog rails view. */
export function renderHomeView({ app, state, viewHost }: ViewRendererContext): void {
  const catalog = selectCatalogState(state);

  if (catalog.hero) {
    const h = catalog.hero, id = String(h['id'] ?? ''), art = resolveCatalogArtworkUrl(id, h['backdropUrl'] ?? h['posterUrl']);
    const allow = isHeroPreviewAllowed(app), inList = selectIsItemInWatchlist(state, id);
    const previewUrl = allow ? optStr(h['previewUrl']) : undefined;

    mountEl(viewHost, 'sbc-hero', (hero) => {
      hero.setAttribute('full-bleed', '');
      hero.setAttribute('data-preview-gated', allow ? 'enabled' : 'suppressed');
      hero.autoplayPreview = allow;
      hero.inWatchlist = inList;

      hero.item = {
        id, title: String(h['title'] ?? ''),
        ...pickStrings(h, ['kind', 'rating', 'synopsis', 'durationLabel']),
        year: typeof h['year'] === 'number' ? h['year'] : null,
        ...(art !== undefined ? { backdropUrl: art, posterUrl: art } : {}),
        ...(previewUrl !== undefined ? { previewUrl } : {}),
        inWatchlist: inList,
      };
    });
  }

  const container = mountEl(viewHost, 'div', { className: 'bmsse-home-rails' });
  for (const rail of catalog.rails ?? []) {
    const title = typeof rail['title'] === 'string' ? rail['title'] : '';
    const cards = toRecordArray(rail['items']).filter((e) => typeof e['id'] === 'string').map(toCatalogCard);
    mountEl(container, 'sbc-carousel', { titleText: title, items: cards });
  }
}

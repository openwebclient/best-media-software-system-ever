import type { HomeFeedResult, MediaItem } from '@openwebclient/data-types';
import {
  createThemeManager,
  type BuiltInThemeId,
  type SeoMetadataInput,
} from '@openwebclient/core';
import { renderSsrDocument } from '@openwebclient/core/ssr';
import { trimTrailingSlashes } from '#utils';
import { BACKEND_FLAVOR, type ComposedBackendAdapter, type LibraryRecord, type TargetConfig } from '../../src/shared/types/index.ts';
import { SSR_ITEM_ROUTE_PATTERN, SSR_LIBRARY_ROUTE_PATTERN } from './ssrRoutePatterns.ts';
import type { SsrInitialStatePayload } from '../../src/shared/state/ssrHydration.ts';
import {
  STATIC_ROUTE_TITLES,
  buildItemSeoAndBody,
  buildLibrarySsrSeoAndBody,
  escapeSsrText,
  injectBrowserImportMap,
  isKnownStaticSsrRoute,
  normalizeSsrPath,
} from './ssrHtmlHelpers.ts';
import { SSR_LABEL_KEY, resolveSsrLabel } from './ssrCopy.ts';
import { HTTP_STATUS, type HttpStatus } from './httpStatus.ts';

/** Inputs controlling server-side HTML rendering, SEO metadata, theming, and import-map injection. */
export interface RenderSsrRouteOptions {
  readonly urlPath: string;
  readonly origin?: string;
  readonly basePath?: string;
  readonly backend: ComposedBackendAdapter;
  readonly targetConfig: TargetConfig;
  readonly scriptSrc?: string;
  readonly lang?: string;
  readonly dir?: 'ltr' | 'rtl';
  readonly themeId?: BuiltInThemeId;
  readonly includeBrowserImportMap?: boolean;
}

/** HTTP status, headers, rendered HTML document, and hydration payload returned by `renderSsrRoute`. */
export interface SsrRouteResult {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly html: string;
  readonly initialState: SsrInitialStatePayload;
}

/**
 * Runtime-agnostic Server-Side Rendering (SSR) route renderer for Node,
 * Cloudflare Workers, and AWS Lambda@Edge using `renderSsrDocument`.
 */
export const renderSsrRoute = async (options: RenderSsrRouteOptions): Promise<SsrRouteResult> => {
  const {
    urlPath,
    origin = 'https://media.example.com',
    basePath = '/',
    backend,
    targetConfig,
    scriptSrc = './browserEntry.js',
    lang = 'en-US',
    dir = lang.toLowerCase().startsWith('ar') || lang.toLowerCase().startsWith('he') ? 'rtl' : 'ltr',
    themeId = 'jellyfin-dark',
    includeBrowserImportMap = true,
  } = options;

  const routePath = normalizeSsrPath(urlPath, basePath);
  const siteName = targetConfig.displayName || resolveSsrLabel(SSR_LABEL_KEY.DEFAULT_SITE_NAME);
  const normalizedOrigin = trimTrailingSlashes(origin);
  const canonicalUrl = `${normalizedOrigin}${routePath}`;
  const themeCss = createThemeManager({ themeId }).renderThemeStyleBlock();
  const backendMode = backend.flavor === BACKEND_FLAVOR.OTT ? BACKEND_FLAVOR.OTT : BACKEND_FLAVOR.JELLYFIN;

  let status: HttpStatus = HTTP_STATUS.OK;
  let seo: SeoMetadataInput = { title: siteName, description: `${siteName} catalog`, canonicalUrl, ogType: 'website' };
  let bodyHtml = `<main class="bmsse-ssr-shell"><h1>${escapeSsrText(siteName)}</h1></main>`;

  let libraries: LibraryRecord[] = [];
  let selectedItem: MediaItem | null = null;
  let hero: MediaItem | null = null;
  let rails: HomeFeedResult['rails'] = [];

  const itemMatch = SSR_ITEM_ROUTE_PATTERN.exec(routePath);
  const libMatch = SSR_LIBRARY_ROUTE_PATTERN.exec(routePath);

  if (itemMatch) {
    const mode = itemMatch[1] === 'player' ? 'watch' : 'details';
    const itemId = decodeURIComponent(itemMatch[2] || '');
    selectedItem = await backend.catalog.getItemDetails(itemId).catch(() => null);
    if (!selectedItem) {
      const notFoundLabel = resolveSsrLabel(SSR_LABEL_KEY.NOT_FOUND);
      status = HTTP_STATUS.NOT_FOUND;
      seo = { title: `${notFoundLabel} · ${siteName}`, description: `Item ${itemId} was not found.`, canonicalUrl, ogType: 'website' };
      bodyHtml = `<main class="bmsse-ssr-shell"><h1>${escapeSsrText(notFoundLabel)}</h1><p>Item ${escapeSsrText(itemId)} was not found.</p></main>`;
    } else {
      ({ seo, bodyHtml } = buildItemSeoAndBody(selectedItem, mode, siteName, canonicalUrl, normalizedOrigin));
    }
  } else if (libMatch) {
    const libId = decodeURIComponent(libMatch[1] || '');
    const [libs, homeFeed] = await Promise.all([backend.catalog.getLibraries(), backend.catalog.getHomeFeed()]);
    libraries = libs; hero = homeFeed.hero ?? null; rails = homeFeed.rails ?? [];
    ({ status, seo, bodyHtml } = buildLibrarySsrSeoAndBody(libId, libs.find((l) => l.id === libId)?.name ?? null, siteName, canonicalUrl));
  } else if (routePath === '/' || isKnownStaticSsrRoute(routePath)) {
    const [libs, homeFeed] = await Promise.all([
      backend.catalog.getLibraries(),
      backend.catalog.getHomeFeed(),
    ]);
    libraries = libs;
    hero = homeFeed.hero ?? null;
    rails = homeFeed.rails ?? [];
    selectedItem = hero;

    const sectionTitle = STATIC_ROUTE_TITLES[routePath] || resolveSsrLabel(SSR_LABEL_KEY.CATALOG_FALLBACK);
    seo = {
      title: routePath === '/' ? siteName : `${sectionTitle} · ${siteName}`,
      description: hero?.synopsis || `${sectionTitle} on ${siteName}`,
      canonicalUrl,
      ogType: 'website',
    };

    const links = (rails[0]?.items || []).slice(0, 6)
      .map((it) => `<li><a href="./details/${encodeURIComponent(it.id)}">${escapeSsrText(it.title)}</a></li>`)
      .join('');
    bodyHtml = `<main class="bmsse-ssr-shell"><h1>${escapeSsrText(sectionTitle)}</h1>${hero ? `<p>${escapeSsrText(hero.title)}</p>` : ''}<ul>${links}</ul></main>`;
  } else {
    const pageNotFoundLabel = resolveSsrLabel(SSR_LABEL_KEY.PAGE_NOT_FOUND);
    status = HTTP_STATUS.NOT_FOUND;
    seo = { title: `${pageNotFoundLabel} · ${siteName}`, description: `No route matched ${routePath}.`, canonicalUrl, ogType: 'website' };
    bodyHtml = `<main class="bmsse-ssr-shell"><h1>${escapeSsrText(pageNotFoundLabel)}</h1><p>${escapeSsrText(routePath)}</p></main>`;
  }

  const initialState: SsrInitialStatePayload = { routePath, backendMode, targetConfig, libraries, catalog: { hero, rails, selectedItem } };
  const rendered = renderSsrDocument({ basePath, lang, dir, seo, bodyHtml, initialState: { ...initialState }, themeCss, scriptSrc });
  const html = includeBrowserImportMap ? injectBrowserImportMap(rendered) : rendered;

  return {
    status,
    headers: Object.freeze({
      'content-type': 'text/html; charset=utf-8',
      'cache-control': status === HTTP_STATUS.OK ? 'public, max-age=60, stale-while-revalidate=300' : 'no-store',
      'x-openclient-ssr': '1',
    }),
    html,
    initialState,
  };
};

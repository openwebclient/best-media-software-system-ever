import type { MediaItem } from '@openwebclient/data-types';
import type { SeoMetadataInput } from '@openwebclient/core';
import { trimTrailingSlashes } from '#utils';
import { APP_ROUTES } from '../../src/app/routes.ts';
import { DEFAULT_SSR_LABELS, SSR_LABEL_KEY, resolveSsrLabel } from './ssrCopy.ts';
import { HTTP_STATUS, type HttpStatus } from './httpStatus.ts';

/** Human-readable section titles mapped to static SSR route paths for SEO and shell headings. */
export const STATIC_ROUTE_TITLES: Readonly<Record<string, string>> = Object.freeze({
  '/': DEFAULT_SSR_LABELS[SSR_LABEL_KEY.ROUTE_HOME],
  '/browse': DEFAULT_SSR_LABELS[SSR_LABEL_KEY.ROUTE_BROWSE],
  '/libraries': DEFAULT_SSR_LABELS[SSR_LABEL_KEY.ROUTE_LIBRARIES],
  '/calendar': DEFAULT_SSR_LABELS[SSR_LABEL_KEY.ROUTE_CALENDAR],
  '/plans': DEFAULT_SSR_LABELS[SSR_LABEL_KEY.ROUTE_PLANS],
  '/comics': DEFAULT_SSR_LABELS[SSR_LABEL_KEY.ROUTE_COMICS],
  '/search': DEFAULT_SSR_LABELS[SSR_LABEL_KEY.ROUTE_SEARCH],
  '/watchlist': DEFAULT_SSR_LABELS[SSR_LABEL_KEY.ROUTE_WATCHLIST],
  '/live-tv': DEFAULT_SSR_LABELS[SSR_LABEL_KEY.ROUTE_LIVE_TV],
  '/music': DEFAULT_SSR_LABELS[SSR_LABEL_KEY.ROUTE_MUSIC],
  '/photos': DEFAULT_SSR_LABELS[SSR_LABEL_KEY.ROUTE_PHOTOS],
  '/settings': DEFAULT_SSR_LABELS[SSR_LABEL_KEY.ROUTE_SETTINGS],
});

export const escapeSsrText = (raw: string): string => {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
};

export const normalizeSsrPath = (rawUrlPath: string, basePath: string): string => {
  const clean = trimTrailingSlashes(rawUrlPath.split('?')[0] || '/') || '/';
  const base = trimTrailingSlashes(basePath);
  if (base && base !== '/' && clean.startsWith(base)) {
    return clean.slice(base.length) || '/';
  }
  return clean;
};

export const isKnownStaticSsrRoute = (pathname: string): boolean => {
  return APP_ROUTES.some(
    (route) => route.path !== '*' && !route.path.includes(':') && route.path === pathname,
  );
};

export const buildItemSeoAndBody = (
  item: MediaItem,
  mode: 'details' | 'watch',
  siteName: string,
  canonicalUrl: string,
  origin: string,
): { seo: SeoMetadataInput; bodyHtml: string } => {
  const imageUrl = typeof item['posterUrl'] === 'string'
    ? item['posterUrl']
    : typeof item['backdropUrl'] === 'string'
      ? item['backdropUrl']
      : `${origin}/images/${encodeURIComponent(item.id)}.jpg`;
  const heading = mode === 'watch' ? `Watch ${item.title}` : item.title;
  const genres = item.genres.length > 0 ? `<p>${escapeSsrText(item.genres.join(' · '))}</p>` : '';

  return {
    seo: {
      title: `${heading} · ${siteName}`,
      description: item.synopsis || `${item.title} on ${siteName}`,
      canonicalUrl,
      imageUrl,
      ogType: mode === 'watch' ? 'video.other' : 'video.tv_show',
    },
    bodyHtml: [
      '<main class="bmsse-ssr-shell">',
      `  <h1>${escapeSsrText(heading)}</h1>`,
      item.synopsis ? `  <p>${escapeSsrText(item.synopsis)}</p>` : '',
      genres,
      `  <a href="./details/${encodeURIComponent(item.id)}">${escapeSsrText(resolveSsrLabel(SSR_LABEL_KEY.ACTION_DETAILS))}</a>`,
      `  <a href="./player/${encodeURIComponent(item.id)}">${escapeSsrText(resolveSsrLabel(SSR_LABEL_KEY.ACTION_PLAY))}</a>`,
      '</main>',
    ].filter(Boolean).join('\n'),
  };
};

/** Builds SSR status, SEO metadata, and semantic HTML body for a `/library/:id` route. */
export const buildLibrarySsrSeoAndBody = (
  libId: string,
  matchedName: string | null,
  siteName: string,
  canonicalUrl: string,
): { status: HttpStatus; seo: SeoMetadataInput; bodyHtml: string } => {
  if (!matchedName) {
    const notFoundLabel = resolveSsrLabel(SSR_LABEL_KEY.NOT_FOUND);
    return {
      status: HTTP_STATUS.NOT_FOUND,
      seo: { title: `${notFoundLabel} · ${siteName}`, description: `Library ${libId} was not found.`, canonicalUrl, ogType: 'website' },
      bodyHtml: `<main class="bmsse-ssr-shell"><h1>${escapeSsrText(notFoundLabel)}</h1><p>Library ${escapeSsrText(libId)} was not found.</p></main>`,
    };
  }
  return {
    status: HTTP_STATUS.OK,
    seo: { title: `${matchedName} · ${siteName}`, description: `Browse ${matchedName} collection on ${siteName}`, canonicalUrl, ogType: 'website' },
    bodyHtml: `<main class="bmsse-ssr-shell"><h1>${escapeSsrText(matchedName)}</h1></main>`,
  };
};

export const injectBrowserImportMap = (html: string): string => {
  const snippet = [
    '  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20512%20512%22%20width%3D%22512%22%20height%3D%22512%22%3E%3Cdefs%3E%3ClinearGradient%20id%3D%22sun-grad-midnight-cinema%22%20x1%3D%2215%25%22%20y1%3D%2210%25%22%20x2%3D%2285%25%22%20y2%3D%2290%25%22%3E%3Cstop%20offset%3D%220%25%22%20stop-color%3D%22%23ff3b47%22%20%2F%3E%3Cstop%20offset%3D%22100%25%22%20stop-color%3D%22%23e50914%22%20%2F%3E%3C%2FlinearGradient%3E%3C%2Fdefs%3E%3Cg%20fill%3D%22url(%23sun-grad-midnight-cinema)%22%3E%3Cpath%20d%3D%22M%20205.68%2054.18%20C%20231.33%2021.29%2C%20291.07%206.45%2C%20348.90%2026.06%20C%20363.84%2034.90%2C%20360.33%2042.09%2C%20339.86%2037.54%20C%20313.98%2039.63%2C%20293.51%2043.28%2C%20277.74%2049.14%20A%20208%20208%200%200%200%20205.68%2054.18%20Z%22%20transform%3D%22rotate(0%20256%20256)%22%20%2F%3E%3Cpath%20d%3D%22M%20205.68%2054.18%20C%20231.33%2021.29%2C%20291.07%206.45%2C%20348.90%2026.06%20C%20363.84%2034.90%2C%20360.33%2042.09%2C%20339.86%2037.54%20C%20313.98%2039.63%2C%20293.51%2043.28%2C%20277.74%2049.14%20A%20208%20208%200%200%200%20205.68%2054.18%20Z%22%20transform%3D%22rotate(45%20256%20256)%22%20%2F%3E%3Cpath%20d%3D%22M%20205.68%2054.18%20C%20231.33%2021.29%2C%20291.07%206.45%2C%20348.90%2026.06%20C%20363.84%2034.90%2C%20360.33%2042.09%2C%20339.86%2037.54%20C%20313.98%2039.63%2C%20293.51%2043.28%2C%20277.74%2049.14%20A%20208%20208%200%200%200%20205.68%2054.18%20Z%22%20transform%3D%22rotate(90%20256%20256)%22%20%2F%3E%3Cpath%20d%3D%22M%20205.68%2054.18%20C%20231.33%2021.29%2C%20291.07%206.45%2C%20348.90%2026.06%20C%20363.84%2034.90%2C%20360.33%2042.09%2C%20339.86%2037.54%20C%20313.98%2039.63%2C%20293.51%2043.28%2C%20277.74%2049.14%20A%20208%20208%200%200%200%20205.68%2054.18%20Z%22%20transform%3D%22rotate(135%20256%20256)%22%20%2F%3E%3Cpath%20d%3D%22M%20205.68%2054.18%20C%20231.33%2021.29%2C%20291.07%206.45%2C%20348.90%2026.06%20C%20363.84%2034.90%2C%20360.33%2042.09%2C%20339.86%2037.54%20C%20313.98%2039.63%2C%20293.51%2043.28%2C%20277.74%2049.14%20A%20208%20208%200%200%200%20205.68%2054.18%20Z%22%20transform%3D%22rotate(180%20256%20256)%22%20%2F%3E%3Cpath%20d%3D%22M%20205.68%2054.18%20C%20231.33%2021.29%2C%20291.07%206.45%2C%20348.90%2026.06%20C%20363.84%2034.90%2C%20360.33%2042.09%2C%20339.86%2037.54%20C%20313.98%2039.63%2C%20293.51%2043.28%2C%20277.74%2049.14%20A%20208%20208%200%200%200%20205.68%2054.18%20Z%22%20transform%3D%22rotate(225%20256%20256)%22%20%2F%3E%3Cpath%20d%3D%22M%20205.68%2054.18%20C%20231.33%2021.29%2C%20291.07%206.45%2C%20348.90%2026.06%20C%20363.84%2034.90%2C%20360.33%2042.09%2C%20339.86%2037.54%20C%20313.98%2039.63%2C%20293.51%2043.28%2C%20277.74%2049.14%20A%20208%20208%200%200%200%20205.68%2054.18%20Z%22%20transform%3D%22rotate(270%20256%20256)%22%20%2F%3E%3Cpath%20d%3D%22M%20205.68%2054.18%20C%20231.33%2021.29%2C%20291.07%206.45%2C%20348.90%2026.06%20C%20363.84%2034.90%2C%20360.33%2042.09%2C%20339.86%2037.54%20C%20313.98%2039.63%2C%20293.51%2043.28%2C%20277.74%2049.14%20A%20208%20208%200%200%200%20205.68%2054.18%20Z%22%20transform%3D%22rotate(315%20256%20256)%22%20%2F%3E%3Cpath%20d%3D%22M%20171.96%2097.95%20A%20179%20179%200%200%201%20340.04%2097.95%22%20fill%3D%22none%22%20stroke%3D%22url(%23sun-grad-midnight-cinema)%22%20stroke-width%3D%2222%22%20stroke-linecap%3D%22round%22%20%2F%3E%3Cpath%20d%3D%22M%20414.05%20171.96%20A%20179%20179%200%200%201%20414.05%20340.04%22%20fill%3D%22none%22%20stroke%3D%22url(%23sun-grad-midnight-cinema)%22%20stroke-width%3D%2222%22%20stroke-linecap%3D%22round%22%20%2F%3E%3Cpath%20d%3D%22M%20340.04%20414.05%20A%20179%20179%200%200%201%20171.96%20414.05%22%20fill%3D%22none%22%20stroke%3D%22url(%23sun-grad-midnight-cinema)%22%20stroke-width%3D%2222%22%20stroke-linecap%3D%22round%22%20%2F%3E%3Cpath%20d%3D%22M%2097.95%20340.04%20A%20179%20179%200%200%201%2097.95%20171.96%22%20fill%3D%22none%22%20stroke%3D%22url(%23sun-grad-midnight-cinema)%22%20stroke-width%3D%2222%22%20stroke-linecap%3D%22round%22%20%2F%3E%3Ccircle%20cx%3D%22256%22%20cy%3D%22256%22%20r%3D%22143%22%20%2F%3E%3C%2Fg%3E%3C%2Fsvg%3E" />',
    '  <script type="importmap">',
    '    {"imports":{"@build-once-spa/runtime-base-path":"./vendor/runtime-base-path/index.js","@openwebclient/core":"./vendor/openwebclient-core/index.js"}}',
    '  </script>',
  ].join('\n');
  return html.replace('</head>', `${snippet}\n</head>`);
};

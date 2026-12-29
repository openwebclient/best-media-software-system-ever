import type { MediaItem } from '@openwebclient/backend-contract';
import type { SeoMetadataInput } from '@openwebclient/core';
import { APP_ROUTES } from '../../src/app/routes.ts';

/** Human-readable section titles mapped to static SSR route paths for SEO and shell headings. */
export const STATIC_ROUTE_TITLES: Readonly<Record<string, string>> = Object.freeze({
  '/': 'Home',
  '/browse': 'Browse Catalog',
  '/libraries': 'Libraries',
  '/calendar': 'Release Calendar',
  '/plans': 'Membership Plans',
  '/comics': 'Comics & Manga',
  '/search': 'Search',
  '/watchlist': 'Watchlist',
  '/live-tv': 'Live TV',
  '/music': 'Music',
  '/photos': 'Photos',
  '/settings': 'Settings',
});

export const escapeSsrText = (raw: string): string => {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
};

export const normalizeSsrPath = (rawUrlPath: string, basePath: string): string => {
  const clean = (rawUrlPath.split('?')[0] || '/').replace(/\/+$/, '') || '/';
  const base = basePath.replace(/\/+$/, '');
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
      `  <a href="./details/${encodeURIComponent(item.id)}">Details</a>`,
      `  <a href="./player/${encodeURIComponent(item.id)}">Play</a>`,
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
): { status: number; seo: SeoMetadataInput; bodyHtml: string } => {
  if (!matchedName) {
    return {
      status: 404,
      seo: { title: `Not Found · ${siteName}`, description: `Library ${libId} was not found.`, canonicalUrl, ogType: 'website' },
      bodyHtml: `<main class="bmsse-ssr-shell"><h1>Not Found</h1><p>Library ${escapeSsrText(libId)} was not found.</p></main>`,
    };
  }
  return {
    status: 200,
    seo: { title: `${matchedName} · ${siteName}`, description: `Browse ${matchedName} collection on ${siteName}`, canonicalUrl, ogType: 'website' },
    bodyHtml: `<main class="bmsse-ssr-shell"><h1>${escapeSsrText(matchedName)}</h1></main>`,
  };
};

export const injectBrowserImportMap = (html: string): string => {
  const snippet = [
    '  <link rel="icon" href="data:," />',
    '  <script type="importmap">',
    '    {"imports":{"@build-once-spa/runtime-base-path":"./vendor/runtime-base-path/index.js","@openwebclient/core":"./vendor/openwebclient-core/index.js"}}',
    '  </script>',
  ].join('\n');
  return html.replace('</head>', `${snippet}\n</head>`);
};

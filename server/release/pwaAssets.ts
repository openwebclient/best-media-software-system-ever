import fs from 'node:fs/promises';
import path from 'node:path';
import { generateServiceWorkerSource, type ServiceWorkerConfig } from '@openwebclient/core';

import { OEM_CANVAS_BACKGROUND_COLOR } from '../../src/shared/styles/themeTokens.ts';
import type { TargetConfig } from '../../src/shared/types/index.ts';
import { buildTvLauncherIconPng } from './oemManifests.ts';

/** CacheStorage bucket retaining offline downloaded media responses across shell updates. */
export const OFFLINE_MEDIA_CACHE_NAME = 'openclient-offline-media-v1';

/** PWA manifest icon descriptor emitted for installable home-screen icons. */
export interface WebAppManifestIcon {
  readonly src: string;
  readonly sizes: string;
  readonly type: 'image/png';
  readonly purpose: 'any maskable';
}

/** W3C Web App Manifest payload generated during release composition. */
export interface WebAppManifest {
  readonly name: string;
  readonly short_name: string;
  readonly start_url: string;
  readonly display: 'standalone';
  readonly theme_color: string;
  readonly background_color: string;
  readonly icons: ReadonlyArray<WebAppManifestIcon>;
}

/** Result returned after writing `manifest.webmanifest`, launcher icons, and `sw.js`. */
export interface EmitPwaReleaseAssetsResult {
  readonly manifestPath: string;
  readonly iconPaths: ReadonlyArray<string>;
  readonly swPath: string;
  readonly manifest: WebAppManifest;
}

/** Builds a valid installable PWA `manifest.webmanifest` object for a target release. */
export const buildWebAppManifest = (
  targetConfig: Pick<TargetConfig, 'displayName'>,
  overrides: Partial<Pick<WebAppManifest, 'short_name' | 'start_url' | 'theme_color' | 'background_color'>> = {},
): WebAppManifest => {
  const bg = overrides.background_color || OEM_CANVAS_BACKGROUND_COLOR;
  return {
    name: targetConfig.displayName || 'OpenClient Media',
    short_name: overrides.short_name || 'OpenClient',
    start_url: overrides.start_url || './',
    display: 'standalone',
    theme_color: overrides.theme_color || bg,
    background_color: bg,
    icons: [
      { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
      { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
    ],
  };
};

/**
 * Wraps `@openwebclient/core` `generateServiceWorkerSource` additively so offline
 * downloaded media requests persist in `openclient-offline-media-v1` and play offline.
 */
export const buildOfflineMediaServiceWorkerSource = (config: ServiceWorkerConfig): string => {
  const base = generateServiceWorkerSource(config).replace(
    'k !== CACHE_NAME',
    'k !== CACHE_NAME && k !== OFFLINE_MEDIA_CACHE',
  );
  const offlineBranch = [
    '  if (isOfflineMediaRequest(req, url)) {',
    '    event.respondWith(handleOfflineMediaRequest(req));',
    '    return;',
    '  }',
  ].join('\n');

  const header = [
    `const OFFLINE_MEDIA_CACHE = ${JSON.stringify(OFFLINE_MEDIA_CACHE_NAME)};`,
    'function isOfflineMediaRequest(req, url) {',
    "  return url.pathname.includes('/downloads/') || url.pathname.includes('/Videos/') || url.searchParams.has('offline') || req.destination === 'video' || req.destination === 'audio';",
    '}',
    'function handleOfflineMediaRequest(req) {',
    '  return caches.open(OFFLINE_MEDIA_CACHE).then((cache) => cache.match(req).then((hit) => hit || fetch(req).then((res) => {',
    '    if (res && res.ok) cache.put(req, res.clone());',
    '    return res;',
    '  })));',
    '}',
    '',
  ].join('\n');

  const messageHandler = [
    '',
    "self.addEventListener('message', (event) => {",
    '  const data = event.data;',
    '  if (!data || typeof data !== "object") return;',
    "  if (data.type === 'SKIP_WAITING') { self.skipWaiting(); return; }",
    "  if (data.type === 'CACHE_OFFLINE_MEDIA') {",
    '    const urls = Array.isArray(data.urls) ? data.urls : (typeof data.url === "string" ? [data.url] : []);',
    '    if (urls.length > 0) event.waitUntil(caches.open(OFFLINE_MEDIA_CACHE).then((c) => c.addAll(urls)));',
    '    return;',
    '  }',
    "  if (data.type === 'REMOVE_OFFLINE_MEDIA' && typeof data.url === 'string') {",
    '    event.waitUntil(caches.open(OFFLINE_MEDIA_CACHE).then((c) => c.delete(data.url)));',
    '  }',
    '});',
    '',
  ].join('\n');

  return `${header}${base.replace('const url = new URL(req.url);', `const url = new URL(req.url);\n${offlineBranch}`)}${messageHandler}`;
};

/** Emits `manifest.webmanifest`, `icons/icon-{192,512}.png`, and enhanced `sw.js` into `outDir`. */
export const emitPwaReleaseAssets = async (options: {
  outDir: string;
  targetConfig: Pick<TargetConfig, 'displayName'>;
  cacheVersion: string;
  precacheUrls: ReadonlyArray<string>;
}): Promise<EmitPwaReleaseAssetsResult> => {
  const { outDir, targetConfig, cacheVersion, precacheUrls } = options;
  const manifest = buildWebAppManifest(targetConfig);
  const manifestPath = path.join(outDir, 'manifest.webmanifest');
  const iconsDir = path.join(outDir, 'icons');

  const icon192Path = path.join(iconsDir, 'icon-192.png');
  const icon512Path = path.join(iconsDir, 'icon-512.png');
  const swPath = path.join(outDir, 'sw.js');

  await fs.mkdir(iconsDir, { recursive: true });

  await Promise.all([
    fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8'),
    fs.writeFile(icon192Path, buildTvLauncherIconPng(192)),
    fs.writeFile(icon512Path, buildTvLauncherIconPng(512)),
    fs.writeFile(swPath, buildOfflineMediaServiceWorkerSource({ cacheVersion, precacheUrls }), 'utf8'),
  ]);

  return { manifestPath, iconPaths: [icon192Path, icon512Path], swPath, manifest };
};
